/* Personale – schede dei lavoratori. Gli attestati arrivano dall'Archivio Ditta (stesso dispositivo):
   un documento appartiene a una persona se l'intestatario contiene il suo nome e cognome. */
(function () {
'use strict';
var KEY = 'personale_v1', AK = 'archivio_ditta_v1';
var TIPI_PERS = ['giudizio di idoneità alla mansione', 'cartellino badge di cantiere']; // unici documenti collegati alla scheda dipendente
var OBBL = [
  ['Idoneità sanitaria', ['giudizio di idoneità alla mansione']],
  ['Tesserino badge di cantiere', ['cartellino badge di cantiere']]
];
var CAMPI = [
  { k: 'nome', label: 'Nome e cognome', req: true }, { k: 'mansione', label: 'Mansione (es. muratore, operaio, preposto)' },
  { k: 'assunzione', label: 'Data di assunzione', type: 'date' }, { k: 'nascita', label: 'Data di nascita', type: 'date' },
  { k: 'cf', label: 'Codice fiscale' }, { k: 'luogo_nascita', label: 'Luogo di nascita' }, { k: 'indirizzo', label: 'Indirizzo (via e numero)' }, { k: 'comune', label: 'CAP, comune e provincia' },
  { k: 'telefono', label: 'Telefono' }, { k: 'email', label: 'E-mail' }, { k: 'livello', label: 'Livello / qualifica' }, { k: 'matricola', label: 'Matricola' }, { k: 'note', label: 'Note', area: true }
];

function $(s) { return document.querySelector(s); }
function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
function pad(n) { return (n < 10 ? '0' : '') + n; }
function parse(s) { if (!s || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return null; var p = s.split('-'), d = new Date(+p[0], +p[1] - 1, +p[2]); return isNaN(d) ? null : d; }
function today() { var d = new Date(); return new Date(d.getFullYear(), d.getMonth(), d.getDate()); }
function fmt(s) { var d = parse(s); return d ? pad(d.getDate()) + '/' + pad(d.getMonth() + 1) + '/' + d.getFullYear() : '—'; }
function days(s) { var d = parse(s); return d ? Math.round((d - today()) / 86400000) : null; }
var toastT;
function toast(m) { var t = $('#toast'); t.textContent = m; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(function () { t.hidden = true; }, 2600); }
function copy(txt) {
  var done = function () { toast('Copiato'); };
  if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt).then(done, fallback); else fallback();
  function fallback() { var t = document.createElement('textarea'); t.value = txt; t.style.position = 'fixed'; t.style.opacity = '0'; document.body.appendChild(t); t.select(); try { document.execCommand('copy'); done(); } catch (e) { toast('Copia non riuscita'); } t.remove(); }
}

/* ---- dati */
var P = { persone: [] };
function load() { try { P = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { P = {}; } P.persone = Array.isArray(P.persone) ? P.persone : []; }
function save() { try { localStorage.setItem(KEY, JSON.stringify(P)); } catch (e) { toast('Memoria piena'); } render(); }
function arch() { try { var a = JSON.parse(localStorage.getItem(AK)) || {}; return { docs: Array.isArray(a.docs) ? a.docs : [], avviso: a.settings && +a.settings.avviso > 0 ? +a.settings.avviso : 60 }; } catch (e) { return { docs: [], avviso: 60 }; } }
function toks(s) { return String(s || '').toLowerCase().replace(/[^a-zàèéìòù' ]/g, ' ').split(/\s+/).filter(Boolean); }
function docsDi(p, A) {
  var t = toks(p.nome); if (!t.length) return [];
  return A.docs.filter(function (d) { if (TIPI_PERS.indexOf(String(d.tipo || '').trim().toLowerCase()) < 0) return false; var x = toks(d.intestatario); return x.length && t.every(function (w) { return x.indexOf(w) >= 0; }); });
}
function altriDocs(p, A) {
  var t = toks(p.nome); if (!t.length) return [];
  return A.docs.filter(function (d) { if (TIPI_PERS.indexOf(String(d.tipo || '').trim().toLowerCase()) >= 0) return false; var x = toks(d.intestatario); return x.length && t.every(function (w) { return x.indexOf(w) >= 0; }); });
}
function stato(d, avv) { var g = days(d.scadenza); if (g === null) return 'senza'; if (g < 0) return 'scaduto'; return g <= avv ? 'urgente' : 'valido'; }
function giorniTxt(d) {
  var g = days(d.scadenza); if (g === null) return 'nessuna scadenza';
  if (g < 0) return 'scaduto da ' + (-g) + (g === -1 ? ' giorno' : ' giorni'); if (g === 0) return 'scade oggi';
  return 'tra ' + g + (g === 1 ? ' giorno' : ' giorni');
}
function mancanti(docs) {
  var tipi = docs.map(function (d) { return String(d.tipo || '').toLowerCase(); });
  return OBBL.filter(function (o) { return !o[1].some(function (t) { return tipi.indexOf(t) >= 0; }); }).map(function (o) { return o[0]; });
}
function riepilogo(p, A) {
  var docs = docsDi(p, A), sc = 0, ur = 0;
  docs.forEach(function (d) { var s = stato(d, A.avviso); if (s === 'scaduto') sc++; else if (s === 'urgente') ur++; });
  var man = mancanti(docs);
  var cls = sc ? 'st-scaduto' : ur ? 'st-urgente' : (man.length ? 'st-prossimo' : 'st-ok');
  var txt = sc ? sc + (sc === 1 ? ' attestato scaduto' : ' attestati scaduti') : ur ? ur + (ur === 1 ? ' in scadenza' : ' in scadenza') : man.length ? 'Mancano: ' + man.join(', ') : 'Attestati in regola';
  if (man.length && (sc || ur)) txt += ' · Mancano: ' + man.join(', ');
  return { docs: docs, sc: sc, ur: ur, man: man, cls: cls, txt: txt, sort: sc ? 0 : ur ? 1 : man.length ? 2 : 3 };
}

/* ---- viste */
var TAB = /[?&]v=esterni/.test(location.search) ? 'sca' : /[?&]v=aut/.test(location.search) ? 'aut' : /[?&]v=dit/.test(location.search) ? 'dit' : 'dip';
function barra(tab) {
  tab = tab || TAB;
  var n = function (k) { return Array.isArray(P[k]) ? P[k].length : 0; };
  var c = function (k, lab) { return '<button class="chip' + (tab === k ? ' on' : '') + '" data-act="tab" data-v="' + k + '">' + lab + '</button>'; };
  return '<div class="chips">' + c('dip', 'Dipendenti (' + P.persone.length + ')') + c('aut', 'Lavoratori autonomi (' + n('autonomi') + ')') + c('dit', 'Ditte esterne (' + n('ditte') + ')') + c('sca', 'Scadenze esterne') + '</div>';
}
function render() {
  if (TAB !== 'dip' && window.Esterni) { window.Esterni.render(TAB); return; }
  var A = arch(), h = barra('dip') + '<div class="dhead" style="align-items:center"><h1 style="flex:1">Personale</h1>' + (P.persone.length ? '<button class="btn sec2 sm" data-act="pdftutti">PDF di tutti</button>' : '') + '<button class="btn" data-act="nuova">+ Persona</button></div>';
  var righe = P.persone.map(function (p) { return { p: p, r: riepilogo(p, A) }; });
  var prob = righe.filter(function (x) { return x.r.sc || x.r.ur; }).length;
  if (prob) h += '<div class="banner ' + (righe.some(function (x) { return x.r.sc; }) ? 'red' : 'org') + '"><div class="bt">' + prob + (prob === 1 ? ' persona con attestati scaduti o in scadenza' : ' persone con attestati scaduti o in scadenza') + '<small>Apri la scheda per vedere quali.</small></div></div>';
  // nomi presenti negli attestati ma non ancora in elenco
  var noti = {}, nuovi = [];
  A.docs.forEach(function (d) {
    var n = (d.intestatario || '').trim(); if (!n) return;
    var cat = String(d.categoria || '');
    if (!/Idoneit/.test(cat)) return;
    if (P.persone.some(function (p) { return docsDi(p, { docs: [d] }).length; })) return;
    var kk = toks(n).sort().join(' '); if (!noti[kk]) { noti[kk] = 1; nuovi.push(n); }
  });
  if (nuovi.length) h += '<div class="box"><h3>Trovati negli attestati</h3><p class="muted small">Queste persone hanno attestati nell\'archivio ma non sono ancora nell\'elenco.</p><div class="tags">' +
    nuovi.map(function (n) { return '<button class="chip" data-act="agg" data-v="' + esc(n) + '">+ ' + esc(n) + '</button>'; }).join('') + '</div></div>';
  if (!righe.length) { $('#main').innerHTML = h + '<div class="empty"><h3>Nessuna persona in elenco</h3><p>Aggiungi i lavoratori. La visita medica e il badge di cantiere caricati nell\'Archivio Ditta si collegano da soli, se il nome dell\'intestatario coincide.</p><button class="btn" data-act="nuova">Aggiungi la prima persona</button></div>'; return; }
  righe.sort(function (a, b) { return a.r.sort - b.r.sort || a.p.nome.localeCompare(b.p.nome, 'it'); });
  $('#main').innerHTML = h + '<div class="list">' + righe.map(function (x) {
    return '<div class="row ' + x.r.cls + '" data-act="apri" data-id="' + esc(x.p.id) + '" style="cursor:pointer"><div class="bar"></div><div class="rmain"><div class="rt">' + esc(x.p.nome) + '</div><div class="rs">' + esc(x.p.mansione || '—') + ' · ' + x.r.docs.length + (x.r.docs.length === 1 ? ' attestato' : ' attestati') + '</div></div>' +
      '<div class="rd"><span>' + esc(x.r.txt) + '</span></div></div>';
  }).join('') + '</div>';
}

function openModal(html) { var m = $('#modal'); m.innerHTML = '<div class="sheet" role="dialog" aria-modal="true">' + html + '</div>'; m.hidden = false; }

/* ---- conferma di cancellazione, con password facoltativa (impostata in Archivio → Altro) */
function passHash(s) {
  s = 'crocioni|' + s;
  if (window.crypto && crypto.subtle && window.TextEncoder) return crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)).then(function (b) { return Array.prototype.map.call(new Uint8Array(b), function (x) { return ('0' + x.toString(16)).slice(-2); }).join(''); });
  var h = 5381; for (var i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0; return Promise.resolve('f' + h);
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
function closeModal() { var m = $('#modal'); m.hidden = true; m.innerHTML = ''; }
function form(p) {
  var v = p || {};
  openModal('<h2>' + (p ? 'Modifica persona' : 'Nuova persona') + '</h2><form id="frm" novalidate>' + CAMPI.map(function (f) {
    return '<label>' + f.label + (f.area ? '<textarea name="' + f.k + '">' + esc(v[f.k] || '') + '</textarea>' : '<input name="' + f.k + '"' + (f.type ? ' type="' + f.type + '"' : '') + ' value="' + esc(v[f.k] || '') + '">') + '</label>';
  }).join('') + '<div class="foot"><button type="button" class="btn sec2" data-act="chiudi">Annulla</button><button class="btn" type="submit">Salva</button></div></form>');
  $('#frm').addEventListener('submit', function (ev) {
    ev.preventDefault(); var o = {}; CAMPI.forEach(function (f) { o[f.k] = $('#frm').elements[f.k].value.trim(); });
    if (!o.nome) { toast('Scrivi nome e cognome'); return; }
    if (p) Object.keys(o).forEach(function (k) { p[k] = o[k]; }); else { o.id = uid(); P.persone.push(o); }
    closeModal(); save(); toast('Salvato');
  });
}
function scheda(id) {
  var p = P.persone.filter(function (x) { return x.id === id; })[0]; if (!p) return;
  var A = arch(), r = riepilogo(p, A);
  var kv = function (k, val, cp) { return val ? '<dt>' + k + '</dt><dd>' + esc(val) + '</dd>' + (cp ? '<button type="button" class="btn sec2 cp" data-act="cp" data-v="' + esc(val) + '">Copia</button>' : '<span></span>') : ''; };
  var docs = r.docs.slice().sort(function (a, b) { var x = days(a.scadenza), y = days(b.scadenza); if (x === null) return 1; if (y === null) return -1; return x - y; });
  var col = { scaduto: 'red', urgente: 'org', valido: 'grn', senza: '' };
  openModal('<h2>' + esc(p.nome) + '</h2>' + (p.mansione ? '<p class="muted" style="margin:-8px 0 12px">' + esc(p.mansione) + '</p>' : '') +
    '<dl class="dl">' + kv('Nome', p.nome, 1) + kv('Codice fiscale', p.cf, 1) + kv('Nato il', p.nascita ? fmt(p.nascita) : '', 1) + kv('Assunto il', p.assunzione ? fmt(p.assunzione) : '', 1) + kv('Luogo di nascita', p.luogo_nascita, 1) + kv('Indirizzo', p.indirizzo, 1) + kv('CAP, comune', p.comune, 1) + kv('Telefono', p.telefono, 1) + kv('E-mail', p.email, 1) + kv('Livello', p.livello, 0) + kv('Matricola', p.matricola, 1) + kv('Note', p.note, 0) + '</dl>' +
    '<h3 style="margin:4px 0 8px">Attestati</h3>' +
    (docs.length ? '<div class="list" style="margin-bottom:12px">' + docs.map(function (d) {
      var s = stato(d, A.avviso);
      return '<div class="kv"><div style="cursor:default"><div class="k">' + esc(d.tipo || 'Documento') + (d.numero ? ' · n. ' + esc(d.numero) : '') + '</div><div class="v">' + (d.scadenza ? fmt(d.scadenza) : 'Nessuna scadenza') + '</div></div><span class="pill ' + col[s] + '">' + giorniTxt(d) + '</span><button class="btn sm dng" data-act="elimdoc" data-id="' + esc(d.id) + '" data-v="' + esc(id) + '">Elimina</button></div>';
    }).join('') + '</div>' : '<p class="muted small">Nessuna visita medica o badge collegati a questo nome.</p>') +
    (function () { var al = altriDocs(p, A); return al.length ? '<details style="margin-bottom:12px"><summary class="muted small" style="cursor:pointer">Altri documenti in archivio collegati a ' + esc(p.nome) + ' (' + al.length + ')</summary><div class="list">' + al.map(function (d) { return '<div class="kv"><div style="cursor:default"><div class="k">' + esc(d.tipo || d.titolo || 'Documento') + '</div><div class="v">' + (d.scadenza ? fmt(d.scadenza) : 'Nessuna scadenza') + ' · ' + esc(d.categoria || '') + '</div></div><button class="btn sm dng" data-act="elimdoc" data-id="' + esc(d.id) + '" data-v="' + esc(id) + '">Elimina</button></div>'; }).join('') + '</div></details>' : ''; })() +
    (r.man.length ? '<div class="banner amb" style="margin-bottom:12px"><div class="bt">Mancano nell\'archivio<small>' + esc(r.man.join(', ')) + '</small></div></div>' : '') +
    '<div class="bar-actions"><button class="btn sm" data-act="pdf" data-id="' + esc(id) + '">Scarica PDF</button><button class="btn sm sec2" data-act="allega" data-id="' + esc(id) + '" data-v="Giudizio di idoneità alla mansione">+ Visita medica</button><button class="btn sm sec2" data-act="allega" data-id="' + esc(id) + '" data-v="Cartellino badge di cantiere">+ Tessera badge di cantiere</button><button class="btn sm sec2" data-act="mod" data-id="' + esc(id) + '">Modifica</button></div>' +
    '<div class="foot" style="justify-content:space-between"><button class="btn dng sm" data-act="del" data-id="' + esc(id) + '">Elimina</button><button class="btn sec2" data-act="chiudi">Chiudi</button></div>');
}
/* ---- PDF */
var PDF_CDN = 'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js';
function loadPdfLib() {
  if (window.jspdf) return Promise.resolve();
  return new Promise(function (ok, ko) { var t = document.createElement('script'); t.src = PDF_CDN; t.onload = ok; t.onerror = function () { ko(new Error('rete')); }; document.head.appendChild(t); });
}
function logoData() {
  return new Promise(function (ok) {
    var i = new Image();
    i.onload = function () { var c = document.createElement('canvas'); c.width = i.naturalWidth; c.height = i.naturalHeight; c.getContext('2d').drawImage(i, 0, 0); ok({ d: c.toDataURL('image/png'), w: i.naturalWidth, h: i.naturalHeight }); };
    i.onerror = function () { ok(null); }; i.src = 'logo.png';
  });
}
var BLU = [26, 44, 128];
function paginaPdf(pdf, p, A, logo, num, tot, o) {
  var r = riepilogo(p, A), W = 210, L = 15, R = 195, y = 14;
  if (logo) { var lh = 30, lw = lh * logo.w / logo.h; pdf.addImage(logo.d, 'PNG', L, y, lw, lh); }
  pdf.setFont('helvetica', 'bold'); pdf.setFontSize(15); pdf.setTextColor(BLU[0], BLU[1], BLU[2]);
  pdf.text('EDILIZIA CROCIONI snc', R, y + 12, { align: 'right' });
  pdf.setFont('helvetica', 'normal'); pdf.setFontSize(10); pdf.setTextColor(90, 100, 120);
  pdf.text('Scheda lavoratore', R, y + 19, { align: 'right' });
  y = 52; pdf.setDrawColor(BLU[0], BLU[1], BLU[2]); pdf.setLineWidth(0.6); pdf.line(L, y - 4, R, y - 4);
  pdf.setFont('helvetica', 'bold'); pdf.setFontSize(20); pdf.setTextColor(20, 25, 45); pdf.text(p.nome, L, y + 4); y += 11;
  if (p.mansione && o.campi.mansione) { pdf.setFont('helvetica', 'normal'); pdf.setFontSize(12); pdf.setTextColor(90, 100, 120); pdf.text(p.mansione, L, y); y += 8; }
  y += 4;
  function titolo(t) { pdf.setFont('helvetica', 'bold'); pdf.setFontSize(12); pdf.setTextColor(BLU[0], BLU[1], BLU[2]); pdf.text(t.toUpperCase(), L, y); pdf.setDrawColor(200, 205, 220); pdf.setLineWidth(0.3); pdf.line(L, y + 1.8, R, y + 1.8); y += 8; }
  function nuovaPag(h) { if (y + h > 275) { pdf.addPage(); y = 20; } }
  var tutti = [['cf', 'Codice fiscale', p.cf], ['nascita', 'Data di nascita', p.nascita ? fmt(p.nascita) : ''], ['assunzione', 'Data di assunzione', p.assunzione ? fmt(p.assunzione) : ''], ['telefono', 'Telefono', p.telefono], ['note', 'Note', p.note]];
  var righe = tutti.filter(function (x) { return o.campi[x[0]] && x[2]; }).map(function (x) { return [x[1], x[2]]; });
  var haCampi = tutti.some(function (x) { return o.campi[x[0]]; });
  if (haCampi) {
  titolo('Dati personali');
  if (!righe.length) { pdf.setFont('helvetica', 'italic'); pdf.setFontSize(10); pdf.setTextColor(120, 125, 140); pdf.text('Nessun dato personale inserito.', L, y); y += 7; }
  righe.forEach(function (x) {
    var tt = pdf.splitTextToSize(String(x[1]), 120); nuovaPag(tt.length * 5.5 + 2);
    pdf.setFont('helvetica', 'normal'); pdf.setFontSize(10); pdf.setTextColor(110, 118, 140); pdf.text(x[0], L, y);
    pdf.setFont('helvetica', 'bold'); pdf.setTextColor(20, 25, 45); pdf.text(tt, 62, y); y += tt.length * 5.5 + 1.5;
  });
  y += 6;
  }
  if (o.att) {
  nuovaPag(30); titolo('Attestati e idoneità');
  var docs = r.docs.filter(function (d) { if (o.tipi.indexOf(String(d.tipo || 'Documento')) < 0) return false; if (o.solo) { var st0 = stato(d, A.avviso); return st0 === 'scaduto' || st0 === 'urgente'; } return true; }).sort(function (a, b) { var x = days(a.scadenza), z = days(b.scadenza); if (x === null) return 1; if (z === null) return -1; return x - z; });
  if (!docs.length) { pdf.setFont('helvetica', 'italic'); pdf.setFontSize(10); pdf.setTextColor(120, 125, 140); pdf.text('Nessun attestato da mostrare.', L, y); y += 7; }
  else {
    var cols = [[L, 'Documento'], [88, 'Numero'], [118, 'Emissione'], [142, 'Scadenza'], [166, 'Stato']];
    pdf.setFillColor(BLU[0], BLU[1], BLU[2]); pdf.rect(L, y - 5, R - L, 7.5, 'F');
    pdf.setFont('helvetica', 'bold'); pdf.setFontSize(9); pdf.setTextColor(255, 255, 255);
    cols.forEach(function (c) { pdf.text(c[1], c[0] + 1.5, y); }); y += 6;
    docs.forEach(function (d, i) {
      var st = stato(d, A.avviso), col = st === 'scaduto' ? [200, 30, 30] : st === 'urgente' ? [210, 110, 0] : st === 'valido' ? [20, 130, 60] : [110, 118, 140];
      var nome = pdf.splitTextToSize(String(d.tipo || 'Documento'), 68), num = pdf.splitTextToSize(String(d.numero || '-'), 28);
      var stt = pdf.splitTextToSize(st === 'senza' ? 'Senza scadenza' : giorniTxt(d), 28);
      var n = Math.max(nome.length, num.length, stt.length), h = n * 4.6 + 3;
      nuovaPag(h);
      if (i % 2 === 0) { pdf.setFillColor(242, 244, 250); pdf.rect(L, y - 4.2, R - L, h, 'F'); }
      pdf.setFont('helvetica', 'bold'); pdf.setFontSize(9); pdf.setTextColor(20, 25, 45); pdf.text(nome, cols[0][0] + 1.5, y);
      pdf.setFont('helvetica', 'normal'); pdf.text(num, cols[1][0] + 1.5, y);
      pdf.text(d.emissione ? fmt(d.emissione) : '-', cols[2][0] + 1.5, y); pdf.text(d.scadenza ? fmt(d.scadenza) : '-', cols[3][0] + 1.5, y);
      pdf.setFont('helvetica', 'bold'); pdf.setTextColor(col[0], col[1], col[2]); pdf.text(stt, cols[4][0] + 1.5, y);
      y += h;
    });
  }
  y += 4;
  }
  if (o.man && r.man.length) {
    y += 6; nuovaPag(24); titolo('Da integrare');
    pdf.setFont('helvetica', 'normal'); pdf.setFontSize(10); pdf.setTextColor(180, 90, 0);
    pdf.text('Non risultano in archivio: ' + r.man.join(', ') + '.', L, y);
  }
}
function creaPdf(persone, o) {
  toast('Preparo il PDF...');
  return Promise.all([loadPdfLib(), logoData()]).then(function (v) {
    var A = arch(), pdf = new window.jspdf.jsPDF({ unit: 'mm', format: 'a4', compress: true }), logo = v[1], inizi = [];
    persone.forEach(function (p, i) { if (i) pdf.addPage(); inizi.push(pdf.getNumberOfPages()); paginaPdf(pdf, p, A, logo, i + 1, persone.length, o); });
    var tot = pdf.getNumberOfPages(), oggi = new Date(), data = pad(oggi.getDate()) + '/' + pad(oggi.getMonth() + 1) + '/' + oggi.getFullYear();
    for (var k = 1; k <= tot; k++) {
      pdf.setPage(k); pdf.setFont('helvetica', 'normal'); pdf.setFontSize(8); pdf.setTextColor(130, 135, 150);
      pdf.setDrawColor(200, 205, 220); pdf.setLineWidth(0.3); pdf.line(15, 284, 195, 284);
      pdf.text('Edilizia Crocioni snc - Generato il ' + data, 15, 289); pdf.text('Pagina ' + k + ' di ' + tot, 195, 289, { align: 'right' });
    }
    pdf._inizi = inizi; return pdf;
  });
}
/* ---- file degli attestati (stesso archivio locale dell'Archivio Ditta) */
function odb() { return new Promise(function (ok, ko) { var r = indexedDB.open('archivio_ditta', 2); r.onupgradeneeded = function () { var n = r.result.objectStoreNames; if (!n.contains('files')) r.result.createObjectStore('files'); if (!n.contains('meta')) r.result.createObjectStore('meta'); }; r.onsuccess = function () { ok(r.result); }; r.onerror = function () { ko(r.error); }; }); }
function fgetOn(id) { return (window.HubSync && HubSync.prendi) ? HubSync.prendi(id) : fget(id); }
function fget(id) { return odb().then(function (d) { return new Promise(function (ok, ko) { var q = d.transaction('files', 'readonly').objectStore('files').get(id); q.onsuccess = function () { ok(q.result || null); }; q.onerror = function () { ko(q.error); }; }); }); }
function immaginePng(blob) {
  /* ridimensiona e comprime (JPEG) le foto allegate: pagina A4 a ~150 dpi bastano per leggere i documenti */
  return new Promise(function (ok, ko) {
    var u = URL.createObjectURL(blob), i = new Image();
    i.onload = function () {
      var k = Math.min(1, 1700 / Math.max(i.naturalWidth, i.naturalHeight)), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(i.naturalWidth * k)); c.height = Math.max(1, Math.round(i.naturalHeight * k));
      var x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(i, 0, 0, c.width, c.height); URL.revokeObjectURL(u);
      c.toBlob(function (b) { b.arrayBuffer().then(function (ab) { ok({ bytes: ab, w: c.width, h: c.height }); }); }, 'image/jpeg', 0.72);
    };
    i.onerror = function () { URL.revokeObjectURL(u); ko(); }; i.src = u;
  });
}
function allegati(p, A, o) {
  return docsDi(p, A).filter(function (d) { if (!d.file) return false; if (o.tipi.indexOf(String(d.tipo || 'Documento')) < 0) return false; if (o.solo) { var st = stato(d, A.avviso); return st === 'scaduto' || st === 'urgente'; } return true; })
    .sort(function (a, b) { var x = days(a.scadenza), y = days(b.scadenza); if (x === null) return 1; if (y === null) return -1; return x - y; });
}
function unisciPdf(base, docs, gruppi) {
  /* gruppi (facoltativo): [{da, a, docs}] = pagine (da..a, dalla 1) della scheda di ciascuno seguite dai suoi file. Senza gruppi: tutte le pagine, poi tutti i file. */
  return new Promise(function (ok, ko) { if (window.PDFLib) return ok(); var t = document.createElement('script'); t.src = 'https://cdnjs.cloudflare.com/ajax/libs/pdf-lib/1.17.1/pdf-lib.min.js'; t.onload = ok; t.onerror = function () { ko(new Error('rete')); }; document.head.appendChild(t); }).then(function () {
    var PL = window.PDFLib, saltati = [];
    return Promise.all([PL.PDFDocument.create(), base.arrayBuffer()]).then(function (v) {
      var out = v[0], baseBytes = v[1];
      return PL.PDFDocument.load(baseBytes).then(function (src) {
        var add = function (bytes) { return window.aggiungiPdf(out, PL, bytes); };
        var tot = src.getPageCount(); if (!gruppi) gruppi = [{ da: 1, a: tot, docs: docs }];
        var seq = Promise.resolve();
        gruppi.forEach(function (g) {
          seq = seq.then(function () {
            var idx = []; for (var k = g.da - 1; k <= g.a - 1 && k < tot; k++) idx.push(k);
            return out.copyPages(src, idx).then(function (pp) { pp.forEach(function (pg) { out.addPage(pg); }); });
          });
          (g.docs || []).forEach(function (d) {
            seq = seq.then(function () { return fgetOn(d.id); }).then(function (b) {
              var nome = (d.tipo || 'Documento') + ' (' + (d.intestatario || '') + ')';
              if (!b) { saltati.push(nome + ': file non ancora su questo dispositivo'); return; }
              var t = (b.type || d.file.type || '').toLowerCase(), nm = String(d.file.name || '').toLowerCase();
              if (t.indexOf('pdf') >= 0 || /\.pdf$/.test(nm)) return b.arrayBuffer().then(add).catch(function () { saltati.push(nome); });
              if (t.indexOf('image') === 0) return immaginePng(b).then(function (im) {
                return out.embedJpg(im.bytes).then(function (img) {
                  var W = 595, H = 842, m = 28, k = Math.min((W - 2 * m) / im.w, (H - 2 * m) / im.h, 1), w = im.w * k, h = im.h * k, pg = out.addPage([W, H]);
                  pg.drawImage(img, { x: (W - w) / 2, y: (H - h) / 2, width: w, height: h });
                });
              }).catch(function () { saltati.push(nome); });
              saltati.push(nome);
            });
          });
        });
        return seq.then(function () { return out.save(); }).then(function (u8) { return { blob: new Blob([u8], { type: 'application/pdf' }), saltati: saltati }; });
      });
    });
  });
}
function scarica(blob, nome) { var u = URL.createObjectURL(blob), a = document.createElement('a'); a.href = u; a.download = nome; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(u); }, 30000); }
function scaricaPdf(persone, nomeFile, o) {
  creaPdf(persone, o).then(function (pdf) {
    if (!o.allega) { pdf.save(nomeFile); toast('PDF scaricato'); return; }
    var A = arch(), tot = pdf.getNumberOfPages(), gr = persone.map(function (p, i) { return { da: pdf._inizi[i], a: (i + 1 < persone.length ? pdf._inizi[i + 1] - 1 : tot), docs: allegati(p, A, o) }; });
    toast('Aggiungo i file degli attestati...');
    return unisciPdf(pdf.output('blob'), null, gr).then(function (r) {
      scarica(r.blob, nomeFile); toast(r.saltati.length ? 'PDF scaricato, ma ' + r.saltati.length + ' file non inclusi: ' + r.saltati.slice(0, 2).join('; ') : 'PDF scaricato con i file degli attestati');
    });
  }).catch(function () { toast('Per creare il PDF serve la connessione a internet'); });
}
function slug(s) { return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-|-$/g, ''); }

function dialogoPdf(sel) {
  var A = arch(), pers = P.persone.slice().sort(function (a, b) { return a.nome.localeCompare(b.nome, 'it'); });
  var ts = {}; pers.forEach(function (p) { docsDi(p, A).forEach(function (d) { ts[d.tipo || 'Documento'] = 1; }); });
  var tipi = Object.keys(ts).sort();
  var chk = function (nm, val, lab, on) { return '<label><input type="checkbox" name="' + nm + '" value="' + esc(val) + '"' + (on ? ' checked' : '') + '>' + esc(lab) + '</label>'; };
  var tn = function (g) { return '<div class="bar-actions" style="margin:0 0 6px"><button type="button" class="btn sm sec2" data-act="sel" data-v="' + g + ':1">Seleziona tutti</button><button type="button" class="btn sm sec2" data-act="sel" data-v="' + g + ':0">Nessuno</button></div>'; };
  openModal('<h2>Scarica PDF</h2><form id="frm" novalidate>' +
    '<h3 style="margin:0 0 6px">Persone</h3>' + (pers.length > 1 ? tn('pe') : '') + '<div class="checks" style="max-height:24vh;margin-bottom:14px">' + pers.map(function (p) { return chk('pe', p.id, p.nome, sel.indexOf(p.id) >= 0); }).join('') + '</div>' +
    '<h3 style="margin:0 0 6px">Dati personali</h3><div class="checks" style="max-height:none;margin-bottom:14px">' +
    chk('ca', 'mansione', 'Mansione', 1) + chk('ca', 'cf', 'Codice fiscale', 1) + chk('ca', 'nascita', 'Data di nascita', 1) + chk('ca', 'assunzione', 'Data di assunzione', 1) + chk('ca', 'telefono', 'Telefono', 1) + chk('ca', 'note', 'Note', 1) + '</div>' +
    '<h3 style="margin:0 0 6px">Attestati</h3><div class="checks" style="max-height:none;margin-bottom:8px">' + chk('att', '1', 'Includi la tabella degli attestati', 1) + chk('allega', '1', 'Allega i file degli attestati (PDF e foto, in un unico PDF)', 1) + chk('solo', '1', 'Solo scaduti e in scadenza', 0) + chk('man', '1', 'Mostra cosa manca (formazione e idoneità)', 1) + '</div>' +
    (tipi.length ? '<p class="muted small" style="margin:8px 0 6px">Quali attestati includere:</p>' + tn('ti') + '<div class="checks" style="margin-bottom:14px">' + tipi.map(function (t) { return chk('ti', t, t, 1); }).join('') + '</div>' : '') +
    '<div class="foot"><button type="button" class="btn sec2" data-act="chiudi">Annulla</button><button class="btn" type="submit">Scarica PDF</button></div></form>');
  $('#frm').addEventListener('submit', function (ev) {
    ev.preventDefault();
    var vals = function (nm) { return Array.prototype.slice.call(document.querySelectorAll('#frm input[name="' + nm + '"]:checked')).map(function (i) { return i.value; }); };
    var ids = vals('pe'); if (!ids.length) { toast('Scegli almeno una persona'); return; }
    var campi = {}; vals('ca').forEach(function (k) { campi[k] = true; });
    var o = { campi: campi, allega: vals('allega').length > 0, att: vals('att').length > 0, solo: vals('solo').length > 0, man: vals('man').length > 0, tipi: vals('ti') };
    var lista = pers.filter(function (p) { return ids.indexOf(p.id) >= 0; });
    closeModal();
    scaricaPdf(lista, lista.length === 1 ? 'Scheda-' + slug(lista[0].nome) + '.pdf' : 'Schede-personale-Crocioni.pdf', o);
  });
}

var ACT = {
  'dati-csv': function () { window.DatiAzienda.esportaCsv(); toast('Dati scaricati (apri con Excel)'); },
  'dati-json': function () { window.DatiAzienda.esportaJson(); toast('Dati scaricati'); },
  elimdoc: function (d) {
    var A; try { A = JSON.parse(localStorage.getItem(AK)) || {}; } catch (x) { A = {}; }
    var doc = (A.docs || []).filter(function (z) { return z.id === d.id; })[0]; if (!doc) return;
    confermaElimina('Eliminare «' + (doc.tipo || doc.titolo || 'documento') + '»' + (doc.file ? ' e il suo file' : '') + '? Si cancella anche dall\'Archivio Ditta e non si può annullare.', function () {
      A.docs = A.docs.filter(function (z) { return z.id !== d.id; });
      try { localStorage.setItem(AK, JSON.stringify(A)); } catch (x) { toast('Memoria piena'); return; }
      var r = indexedDB.open('archivio_ditta', 2);
      r.onsuccess = function () { try { r.result.transaction('files', 'readwrite').objectStore('files').delete(d.id); } catch (x) { } };
      toast('Eliminato'); render(); scheda(d.v);
    }, 'Elimina');
  },
  allega: function (d) { formAllegato(d.id, d.v, null); },
  tab: function (d) { TAB = d.v; render(); window.scrollTo(0, 0); },
  nuova: function () { form(null); },
  apri: function (d) { scheda(d.id); },
  mod: function (d) { var p = P.persone.filter(function (x) { return x.id === d.id; })[0]; closeModal(); form(p); },
  agg: function (d) { P.persone.push({ id: uid(), nome: d.v }); save(); toast('Aggiunto'); },
  del: function (d) {
    var p = P.persone.filter(function (x) { return x.id === d.id; })[0];
    confermaElimina('Eliminare la scheda di ' + p.nome + '? Gli attestati nell\'Archivio non vengono toccati.', function () { P.persone = P.persone.filter(function (x) { return x.id !== d.id; }); save(); toast('Eliminata'); });
  },
  pdf: function (d) { dialogoPdf([d.id]); },
  pdftutti: function () { if (P.persone.length) dialogoPdf(P.persone.map(function (x) { return x.id; })); },
  sel: function (d) { var g = d.v.split(':'); Array.prototype.forEach.call(document.querySelectorAll('#frm input[name="' + g[0] + '"]'), function (i) { i.checked = g[1] === '1'; }); },
  cp: function (d) { copy(d.v); },
  chiudi: closeModal
};
/* trascina un file sulla scheda del dipendente: lo salva in Archivio Ditta come visita medica o badge di cantiere */
function haFile(e) { var t = e.dataTransfer && e.dataTransfer.types; return t && Array.prototype.indexOf.call(t, 'Files') >= 0; }
function schedaAperta() { var m = $('#modal'), b = m && !m.hidden && m.querySelector('[data-act="pdf"][data-id]'); return b ? b.getAttribute('data-id') : null; }
var rigaEv = null;
window.addEventListener('dragover', function (e) {
  if (!haFile(e)) return; var md = $('#modal'), aperto = md && !md.hidden && md.querySelector('.sheet');
  if (schedaAperta() || $('#modal #fin')) { e.preventDefault(); var s = $('#modal .sheet'); if (s) s.classList.add('dropsheet'); return; }
  var rw = !aperto && e.target.closest ? e.target.closest('.row[data-act="apri"]') : null;
  if (rigaEv && rigaEv !== rw) rigaEv.classList.remove('dropsheet'); rigaEv = rw;
  if (rw) { e.preventDefault(); rw.classList.add('dropsheet'); }
});
window.addEventListener('dragleave', function (e) { if (e.target === document.documentElement || e.relatedTarget === null) { var s = $('#modal .sheet'); if (s) s.classList.remove('dropsheet'); } });
function formAllegato(id, tipoPre, file) {
  var pers = P.persone.filter(function (x) { return x.id === id; })[0]; if (!pers) return;
  var cur = { f: file || null }, tipi = ['Giudizio di idoneità alla mansione', 'Cartellino badge di cantiere'], nomiTipo = { 'Giudizio di idoneità alla mansione': 'Visita medica', 'Cartellino badge di cantiere': 'Tessera badge di cantiere' };
  var riga = function () { return cur.f ? '<span>' + esc(cur.f.name) + '</span>' : '<span class="muted">Nessun file: scegli o trascina qui</span>'; };
  openModal('<h2>' + esc(pers.nome) + '</h2><form id="frm" novalidate>' +
    '<div class="filebox" id="filebox" style="display:flex;justify-content:space-between;align-items:center;gap:10px;margin-bottom:12px"><div id="fl">' + riga() + '</div><button type="button" class="btn sm sec2" id="scegli">Scegli file</button></div><input type="file" id="fin" accept=".pdf,image/*,application/pdf" hidden><div class="aistat" id="aist" hidden></div>' +
    '<label>Documento<select name="tipo">' + tipi.map(function (t) { return '<option value="' + esc(t) + '"' + (t === tipoPre ? ' selected' : '') + '>' + nomiTipo[t] + '</option>'; }).join('') + '</select></label>' +
    '<div class="fgrid"><label>Data emissione<input type="date" name="emissione"></label><label>Scadenza<input type="date" name="scadenza"></label></div>' +
    '<div class="foot"><button type="button" class="btn sec2" data-act="chiudi">Annulla</button><button class="btn" type="submit">Salva</button></div></form>');
  var fin = $('#fin'); $('#scegli').onclick = function () { fin.value = ''; fin.click(); };
  var leggiF = function () {
    var st = $('#aist'), f = cur.f, fr = $('#frm'); if (!f || !fr) return;
    var say = function (c, t) { st.hidden = false; st.className = 'aistat ' + c; st.textContent = t; };
    var key = ''; try { key = localStorage.getItem('archivio_ditta_apikey') || ''; } catch (x) { }
    if (!key || !window.leggiDocumentoAI) { say('', 'Lettura automatica non attiva: scegli il documento e le date a mano.'); return; }
    say('', 'Leggo il documento…');
    window.leggiDocumentoAI(f, tipi.map(function (t) { return t; })).then(function (r) {
      if (!document.body.contains(fr)) return;
      var tx = String(r.tipo || '').toLowerCase();
      if (/badge|cartellin|tesserin|tessera/.test(tx)) fr.elements.tipo.value = tipi[1]; else if (/idoneit|visita|medic|sanitar/.test(tx)) fr.elements.tipo.value = tipi[0];
      var ok = function (x) { return /^\d{4}-\d{2}-\d{2}$/.test(x || '') ? x : ''; };
      if (ok(r.data_emissione) && !fr.elements.emissione.value) fr.elements.emissione.value = r.data_emissione;
      if (ok(r.data_scadenza) && !fr.elements.scadenza.value) fr.elements.scadenza.value = r.data_scadenza;
      say('ok', 'Letto dal documento: controlla le date prima di salvare.' + (r.intestatario ? ' Intestatario: ' + r.intestatario + '.' : ''));
    }).catch(function (x) { if (document.body.contains(fr)) say('err', 'Lettura non riuscita: ' + (x.message === 'nokey' ? 'chiave API mancante' : x.message) + '. Compila a mano.'); });
  };
  fin.onchange = function () { if (fin.files[0]) { cur.f = fin.files[0]; $('#fl').innerHTML = riga(); leggiF(); } };
  if (cur.f) leggiF();
  $('#frm').addEventListener('submit', function (ev) {
    ev.preventDefault(); if (!cur.f) { toast('Scegli o trascina il file'); return; }
    var f = cur.f, tipo = this.elements.tipo.value, sca = this.elements.scadenza.value, emi = this.elements.emissione.value, did = uid();
    var r = indexedDB.open('archivio_ditta', 2);
    r.onupgradeneeded = function () { var n = r.result.objectStoreNames; if (!n.contains('files')) r.result.createObjectStore('files'); if (!n.contains('meta')) r.result.createObjectStore('meta'); };
    r.onerror = function () { toast('Salvataggio file non riuscito'); };
    r.onsuccess = function () {
      var t = r.result.transaction('files', 'readwrite'); t.objectStore('files').put(f, did);
      t.onerror = function () { toast('Salvataggio file non riuscito'); };
      t.oncomplete = function () {
        var a; try { a = JSON.parse(localStorage.getItem(AK)) || {}; } catch (x) { a = {}; }
        if (!Array.isArray(a.docs)) a.docs = []; if (!a.v) a.v = 2;
        a.docs.push({ id: did, createdAt: Date.now(), categoria: 'Idoneità sanitarie', tipo: tipo, titolo: tipo + ' – ' + pers.nome, intestatario: pers.nome, numero: '', ente: '', emissione: emi || '', scadenza: sca || '', note: '', calcolata: false, file: { name: f.name, type: f.type || 'application/octet-stream', size: f.size } });
        try { localStorage.setItem(AK, JSON.stringify(a)); } catch (x) { toast('Memoria piena'); return; }
        toast('Salvato'); closeModal(); render(); scheda(id);
      };
    };
  });
}
window.addEventListener('drop', function (e) {
  if (!haFile(e)) return; var sc = $('#modal .sheet'); if (sc) sc.classList.remove('dropsheet');
  var fm = $('#modal #fin');
  if (fm) { e.preventDefault(); var f0 = e.dataTransfer.files[0]; if (f0) { var dt = new DataTransfer(); dt.items.add(f0); fm.files = dt.files; fm.onchange(); } return; }
  var id = schedaAperta(), md = $('#modal'), aperto = md && !md.hidden && md.querySelector('.sheet');
  if (!id && !aperto) { var rw = e.target.closest && e.target.closest('.row[data-act="apri"]'); if (rw) { id = rw.getAttribute('data-id'); rw.classList.remove('dropsheet'); } }
  if (!id) return; e.preventDefault();
  var f = e.dataTransfer.files[0]; if (f) formAllegato(id, 'Giudizio di idoneità alla mansione', f);
});
document.addEventListener('click', function (ev) {
  var t = ev.target.closest('[data-act]'); if (!t) { if (ev.target.id === 'modal' && !ev.target.querySelector('input,textarea,select')) closeModal(); return; }
  var a = ACT[t.getAttribute('data-act')]; if (!a) return; ev.preventDefault();
  a({ v: t.getAttribute('data-v'), id: t.getAttribute('data-id') });
});
document.addEventListener('keydown', function (ev) { if (ev.key === 'Escape' && !$('#modal').hidden) closeModal(); });
window.PersCtx = { go: function (t) { TAB = t; render(); window.scrollTo(0, 0); }, render: render, loadPdfLib: loadPdfLib, logoData: logoData, unisciPdf: unisciPdf, scarica: scarica, pad: pad, get P() { return P; }, save: save, toast: toast, openModal: openModal, closeModal: closeModal, confermaElimina: confermaElimina, esc: esc, uid: uid, fmt: fmt, days: days, arch: arch, barra: barra, ACT: ACT };
if (window.Esterni) window.Esterni.reg();
load(); if (window.Esterni) window.Esterni.aggiorna(); render(); if (window.Esterni && window.Esterni.daLink) window.Esterni.daLink();
if ('serviceWorker' in navigator && location.protocol.indexOf('http') === 0) navigator.serviceWorker.register('sw.js').catch(function () { });
})();
