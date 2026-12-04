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
var DEFG = [60, 30, 15, 7, 3, 2, 1, 0];
function giorniAvviso() { try { var a = JSON.parse(localStorage.getItem(AK)) || {}; var g = a.settings && a.settings.giorni; if (Array.isArray(g) && g.length) return g.map(Number).filter(function (x) { return x >= 0; }).sort(function (x, y) { return y - x; }); } catch (e) { } return DEFG.slice(); }
/* tutte le scadenze: archivio + personale (autonomi e ditte esterne; i dipendenti stanno già nell'archivio) */
function datiAll() {
  var A = dati(), ext = [], P; try { P = JSON.parse(localStorage.getItem('personale_v1')) || {}; } catch (e) { P = {}; }
  [['autonomi', 'Lavoratore autonomo', 'aut'], ['ditte', 'Ditta esterna', 'dit']].forEach(function (k) {
    (Array.isArray(P[k[0]]) ? P[k[0]] : []).forEach(function (so) { (Array.isArray(so.docs) ? so.docs : []).forEach(function (d) {
      ext.push({ id: d.id, tipo: d.tipo, intestatario: so.nome, categoria: k[1], numero: d.numero, ente: d.ente, scadenza: d.scadenza, esterno: k[2] });
    }); });
  });
  var mie = []; try { (window.SCAD ? window.SCAD.dati() : []).forEach(function (x) { if (!x.fatta && !x.sospeso && x.data) mie.push({ id: x.id, tipo: x.titolo || 'Scadenza', intestatario: 'Scadenziario', scadenza: x.data, mia: true }); }); } catch (e) { }
  A.docs = A.docs.concat(ext, mie); return A;
}
function lista() {
  var A = datiAll();
  var l = A.docs.filter(function (d) { return parse(d.scadenza); }).map(function (d) {
    var g = days(d.scadenza);
    return { d: d, g: g, st: g < 0 ? 'scaduto' : g <= A.avviso ? 'urgente' : 'valido', t: d.manuale ? d.titolo + (d.intestatario ? ' - ' + d.intestatario : '') : (d.tipo || d.titolo || 'Documento') + (d.intestatario ? ' - ' + d.intestatario : '') };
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
  var h = '<div class="dhead" style="align-items:center"><h1 style="flex:1">Scadenze</h1><button class="btn" data-act="nuova">+ Scadenza</button></div>';
  h += '<div class="chips">' + FILTRI.map(function (f) { return '<button class="chip' + (ui.f === f[0] ? ' on' : '') + '" data-act="f" data-v="' + f[0] + '">' + f[1] + '</button>'; }).join('') + '</div>';
  if (!L.tot) h += '<div class="empty"><h3>Nessuna scadenza</h3><p>Premi "+ Scadenza" per inserirne una a mano, oppure carica gli attestati nell\'Archivio Ditta: compaiono qui da soli.</p><button class="btn" data-act="nuova">+ Scadenza</button><a class="btn sec2" href="archivio.html">Vai all\'Archivio</a></div>';
  else if (!L.items.length) h += '<div class="empty"><h3>Nessuna scadenza in questo elenco</h3><p>Prova un altro filtro in alto.</p></div>';
  else h += '<div class="list">' + L.items.map(function (x) {
    var cls = { scaduto: 'st-scaduto', urgente: 'st-urgente', valido: 'st-ok' }[x.st];
    if (x.d.manuale) return '<div class="row ' + cls + '" data-act="apri-m" data-id="' + esc(x.d.id) + '" style="cursor:pointer"><div class="bar"></div><div class="rmain"><div class="rt">' + esc(x.d.titolo) + '</div><div class="rs">' + esc([x.d.intestatario, x.d.ricorrenza ? 'si ripete ' + RIC[x.d.ricorrenza][0] : 'scadenza manuale'].filter(Boolean).join(' - ')) + '</div></div><div class="rd"><b>' + fmt(x.d.scadenza) + '</b><span>' + giorniTxt(x.g) + '</span></div></div>';
    return '<a class="row ' + cls + '" href="' + (x.d.mia ? 'scadenziario.html#s=' + encodeURIComponent(x.d.id) : x.d.esterno ? 'personale.html?v=' + x.d.esterno : 'archivio.html') + '" style="color:inherit"><div class="bar"></div><div class="rmain"><div class="rt">' + esc(x.t) + '</div><div class="rs">' + esc([x.d.numero ? 'N. ' + x.d.numero : '', x.d.ente].filter(Boolean).join(' - ') || esc(x.d.categoria || '')) + '</div></div><div class="rd"><b>' + fmt(x.d.scadenza) + '</b><span>' + giorniTxt(x.g) + '</span></div></a>';
  }).join('') + '</div>';
  if (L.senza) h += '<p class="muted small" style="margin-top:10px">' + L.senza + (L.senza === 1 ? ' documento senza scadenza non compare' : ' documenti senza scadenza non compaiono') + ' in questo elenco.</p>';
  h += '<div class="box" style="margin-top:16px"><h3>Invia l\'elenco per e-mail</h3><p class="muted small">Prepara un messaggio con le scadenze che vedi qui sopra. Scrivi l\'indirizzo a cui mandarlo, anche il tuo.</p>' +
    '<label>Indirizzo e-mail<input id="em" type="email" inputmode="email" autocomplete="email" placeholder="nome@esempio.it" value="' + esc(em) + '"></label>' +
    '<div class="bar-actions"><button class="btn sm" data-act="gmail">Apri in Gmail</button><button class="btn sm sec2" data-act="posta">Apri nella posta</button><button class="btn sm sec2" data-act="copia">Copia il testo</button></div>' +
    '<p class="hint" style="margin-top:0">L\'e-mail parte quando premi Invia nella tua posta. Per averla in automatico serve la sincronizzazione online: la facciamo dopo.</p></div>';
  h += '<div class="box"><h3>Giorni degli avvisi</h3><p class="muted small">Alert e e-mail partono quando mancano esattamente questi giorni alla scadenza (e per le scadute: il giorno dopo e poi ogni 7 giorni). Valgono per tutto: archivio, dipendenti, autonomi e ditte esterne.</p><label>Giorni, separati da virgola<input id="gav" inputmode="numeric" value="' + esc(giorniAvviso().join(', ')) + '" placeholder="60, 30, 15, 7, 3, 1, 0"></label><div class="bar-actions"><button class="btn sm" data-act="salva-giorni">Salva</button></div></div>';
  h += '<div class="box"><h3>Promemoria nel calendario</h3><p class="muted small">Scarica un file che aggiunge le scadenze al calendario del telefono o del PC, con avviso ' + L.avviso + ' giorni prima, 7 giorni prima e il giorno stesso alle 8 del mattino. Sarà il calendario del telefono a mandarti la notifica.</p><button class="btn sm sec2" data-act="ics">Scarica per il calendario</button></div>';
  $('#main').innerHTML = h;
}
function email() { var e = $('#em') ? $('#em').value.trim() : ''; try { localStorage.setItem(EK, e); } catch (x) { } return e; }
function oggetto() { return 'Scadenze Edilizia Crocioni al ' + fmt(iso(new Date())); }
function corto(t) { return t.length > 1700 ? t.slice(0, 1650) + '\n...\n(elenco completo nell\'app)' : t; }
function icsEsc(s) { return String(s || '').replace(/\\/g, '\\\\').replace(/;/g, '\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n'); }
function ics() {
  var A = datiAll(), l = A.docs.filter(function (d) { return parse(d.scadenza); });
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

/* ---- scadenze inserite a mano: salvate nell'archivio come documenti della categoria "Scadenze manuali" */
var RIC = { '1': ['ogni mese', 1], '3': ['ogni 3 mesi', 3], '6': ['ogni 6 mesi', 6], '12': ['ogni anno', 12], '24': ['ogni 2 anni', 24] };
var CATM = 'Scadenze manuali';
function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
function openModal(html) { var m = $('#modal'); m.innerHTML = '<div class="sheet" role="dialog" aria-modal="true">' + html + '</div>'; m.hidden = false; }
function closeModal() { var m = $('#modal'); m.hidden = true; m.innerHTML = ''; }
function scrivi(fn) {
  var a; try { a = JSON.parse(localStorage.getItem(AK)) || {}; } catch (e) { a = {}; }
  a.docs = Array.isArray(a.docs) ? a.docs : []; fn(a);
  try { localStorage.setItem(AK, JSON.stringify(a)); } catch (e) { toast('Memoria piena'); }
  /* aggiorna il riepilogo per la home */
  try {
    var A = dati(), items = A.docs.filter(function (d) { var g = days(d.scadenza); return g !== null && g <= A.avviso; }).sort(function (x, y) { return days(x.scadenza) - days(y.scadenza); })
      .map(function (d) { var g = days(d.scadenza); return { t: (d.manuale ? d.titolo : d.tipo + (d.intestatario ? ' – ' + d.intestatario : '')), s: g < 0 ? 'scaduto' : 'urgente', g: giorniTxt(g), d: d.scadenza }; });
    localStorage.setItem('piattaforma_alert_archivio', JSON.stringify({ n: A.docs.length, items: items, ts: Date.now() }));
  } catch (e) { }
  render();
}
function aggiungiMesi(s, m) { var d = parse(s), g = d.getDate(); d.setDate(1); d.setMonth(d.getMonth() + m); var ult = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate(); d.setDate(Math.min(g, ult)); return iso(d); }
function formScad(d) {
  var v = d || { titolo: '', scadenza: '', intestatario: '', ricorrenza: '', note: '' };
  openModal('<h2>' + (d ? 'Modifica scadenza' : 'Nuova scadenza') + '</h2><form id="frm" novalidate>' +
    '<label>Che cosa scade<input name="titolo" value="' + esc(v.titolo) + '" placeholder="Es. Revisione furgone, bollo, abbonamento"></label>' +
    '<label>Data di scadenza<input name="scadenza" type="date" value="' + esc(v.scadenza) + '"></label>' +
    '<label>Riferita a (facoltativo)<input name="intestatario" value="' + esc(v.intestatario || '') + '" placeholder="Persona, mezzo o cantiere"></label>' +
    '<label>Si ripete<select name="ricorrenza"><option value="">No, una volta sola</option>' + Object.keys(RIC).map(function (k) { return '<option value="' + k + '"' + (String(v.ricorrenza) === k ? ' selected' : '') + '>' + RIC[k][0] + '</option>'; }).join('') + '</select></label>' +
    '<label>Note<textarea name="note">' + esc(v.note || '') + '</textarea></label>' +
    '<div class="foot"><button type="button" class="btn sec2" data-act="chiudi">Annulla</button><button class="btn" type="submit">Salva</button></div></form>');
  $('#frm').addEventListener('submit', function (ev) {
    ev.preventDefault(); var f = $('#frm').elements, o = { titolo: f.titolo.value.trim(), scadenza: f.scadenza.value, intestatario: f.intestatario.value.trim(), ricorrenza: f.ricorrenza.value, note: f.note.value.trim() };
    if (!o.titolo || !parse(o.scadenza)) { toast('Scrivi che cosa scade e la data'); return; }
    closeModal();
    scrivi(function (a) {
      if (d) { var x = a.docs.filter(function (z) { return z.id === d.id; })[0]; if (x) Object.assign(x, o, { tipo: 'Scadenza manuale' }); }
      else a.docs.push({ id: uid(), categoria: CATM, tipo: 'Scadenza manuale', manuale: true, titolo: o.titolo, intestatario: o.intestatario, numero: '', ente: '', emissione: '', scadenza: o.scadenza, note: o.note, ricorrenza: o.ricorrenza, calcolata: false });
    }); toast('Salvato');
  });
}
function doc(id) { return dati().docs.filter(function (z) { return z.id === id; })[0]; }
function passHash(t) {
  t = 'crocioni|' + t;
  if (window.crypto && crypto.subtle && window.TextEncoder) return crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)).then(function (b) { return Array.prototype.map.call(new Uint8Array(b), function (x) { return ('0' + x.toString(16)).slice(-2); }).join(''); });
  var h = 5381; for (var i = 0; i < t.length; i++) h = ((h << 5) + h + t.charCodeAt(i)) | 0; return Promise.resolve('f' + h);
}
function delPass() { try { return localStorage.getItem('piattaforma_delpass') || ''; } catch (e) { return ''; } }
function confermaElimina(msg, onYes, label) {
  var hp = delPass();
  openModal('<h2>Conferma cancellazione</h2><p>' + esc(msg) + '</p>' + (hp ? '<label>Password di cancellazione<input type="text" id="dp" name="conferma-cancellazione" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" data-lpignore="true" data-1p-ignore style="-webkit-text-security:disc;text-security:disc"></label><div id="dperr" class="small" style="color:#ff8f8f;min-height:18px"></div>' : '') +
    '<div class="foot"><button class="btn sec2" data-act="chiudi">Annulla</button><button class="btn dng" id="cf-yes">' + (label || 'Elimina') + '</button></div>');
  var vai = function () { if (!hp) { closeModal(); onYes(); return; } passHash($('#dp').value).then(function (h) { if (h === hp) { closeModal(); onYes(); } else { $('#dperr').textContent = 'Password errata'; } }); };
  $('#cf-yes').addEventListener('click', vai);
  if (hp) { $('#dp').focus(); $('#dp').addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); vai(); } }); }
}
function dettaglioM(id) {
  var d = doc(id); if (!d) return; var g = days(d.scadenza);
  openModal('<h2>' + esc(d.titolo) + '</h2><p style="margin:-8px 0 12px"><span class="pill ' + (g < 0 ? 'red' : 'org') + '">' + giorniTxt(g) + '</span></p>' +
    '<dl class="dl"><dt>Scadenza</dt><dd>' + fmt(d.scadenza) + '</dd><span></span>' + (d.intestatario ? '<dt>Riferita a</dt><dd>' + esc(d.intestatario) + '</dd><span></span>' : '') + (d.ricorrenza ? '<dt>Si ripete</dt><dd>' + RIC[d.ricorrenza][0] + '</dd><span></span>' : '') + (d.note ? '<dt>Note</dt><dd>' + esc(d.note) + '</dd><span></span>' : '') + '</dl>' +
    '<div class="bar-actions"><button class="btn sm" data-act="fatta" data-id="' + esc(id) + '">' + (d.ricorrenza ? 'Fatta: rinnova la scadenza' : 'Fatta: togli dall\'elenco') + '</button><button class="btn sm sec2" data-act="mod-m" data-id="' + esc(id) + '">Modifica</button></div>' +
    '<div class="foot" style="justify-content:space-between"><button class="btn dng sm" data-act="del-m" data-id="' + esc(id) + '">Elimina</button><button class="btn sec2" data-act="chiudi">Chiudi</button></div>');
}

var ACT = {
  'salva-giorni': function () {
    var v = ($('#gav').value || '').split(/[^0-9]+/).filter(Boolean).map(Number).filter(function (x, i, a) { return x >= 0 && x <= 365 && a.indexOf(x) === i; }).sort(function (x, y) { return y - x; });
    if (!v.length) { toast('Scrivi almeno un numero di giorni'); return; }
    scrivi(function (a) { a.settings = a.settings || {}; a.settings.giorni = v; a.settings.avviso = v[0] || 60; }); toast('Salvato: avvisi a ' + v.join(', ') + ' giorni');
  },
  f: function (d) { ui.f = d.v; render(); },
  nuova: function () { formScad(null); },
  'apri-m': function (d) { dettaglioM(d.id); },
  'mod-m': function (d) { var x = doc(d.id); closeModal(); formScad(x); },
  'del-m': function (d) { confermaElimina('Eliminare questa scadenza?', function () { scrivi(function (a) { a.docs = a.docs.filter(function (z) { return z.id !== d.id; }); }); toast('Eliminata'); }); },
  fatta: function (d) {
    var x = doc(d.id); if (!x) return;
    if (x.ricorrenza) { closeModal(); scrivi(function (a) { var y = a.docs.filter(function (z) { return z.id === d.id; })[0]; var n = aggiungiMesi(y.scadenza, RIC[y.ricorrenza][1]); while (days(n) < 0) n = aggiungiMesi(n, RIC[y.ricorrenza][1]); y.scadenza = n; }); toast('Rinnovata'); }
    else confermaElimina('Segnare come fatta e togliere questa scadenza dall\'elenco?', function () { scrivi(function (a) { a.docs = a.docs.filter(function (z) { return z.id !== d.id; }); }); toast('Tolta dall\'elenco'); }, 'Fatta');
  },
  chiudi: closeModal,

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
  var a = ACT[t.getAttribute('data-act')]; if (!a) return; ev.preventDefault(); a({ v: t.getAttribute('data-v'), id: t.getAttribute('data-id') });
});
document.addEventListener('change', function (ev) { if (ev.target.id === 'em') email(); });
render();
if ('serviceWorker' in navigator && location.protocol.indexOf('http') === 0) navigator.serviceWorker.register('sw.js').catch(function () { });
})();
