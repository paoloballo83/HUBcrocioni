/* Lavoratori autonomi e ditte esterne (sottoschede di Personale).
   Ogni soggetto ha i suoi documenti con scadenza e, se vuoi, il file allegato (salvato sul dispositivo e sincronizzato).
   Le scadenze di autonomi e ditte esterne stanno qui e nella cartella "Scadenze ditte esterne" della home:
   NON finiscono nello scadenzario generale, che resta dedicato ai documenti dell'azienda e dei dipendenti. */
(function () {
'use strict';
var C = function () { return window.PersCtx; };
var TIPI = {
  aut: { key: 'autonomi', titolo: 'Lavoratori autonomi', sing: 'lavoratore autonomo', nuovo: '+ Autonomo',
    docs: ['DURC / iscrizione CCIAA', 'Visura camerale', 'Assicurazione RC', 'Idoneità sanitaria', 'Formazione sicurezza', 'Idoneità tecnico-professionale', 'Documento di identità', 'Altro'],
    campi: [['nome', 'Nome e cognome', 1], ['piva', 'Partita IVA'], ['cf', 'Codice fiscale'], ['telefono', 'Telefono'], ['email', 'E-mail'], ['note', 'Note', 0, 1]] },
  dit: { key: 'ditte', titolo: 'Ditte esterne', sing: 'ditta', nuovo: '+ Ditta',
    docs: ['DURC', 'Visura camerale', 'Assicurazione RCT/RCO', 'Idoneità tecnico-professionale', 'DVR / POS', 'Patente a crediti', 'Formazione lavoratori', 'Idoneità sanitaria lavoratori', 'Elenco lavoratori (UNILAV)', 'Altro'],
    campi: [['nome', 'Ragione sociale', 1], ['piva', 'Partita IVA'], ['referente', 'Referente'], ['telefono', 'Telefono'], ['email', 'E-mail'], ['note', 'Note', 0, 1]] }
};
var F = 'tutti', ui = {};

function $(s) { return document.querySelector(s); }
function esc(s) { return C().esc(s); }
function lista(t) { var P = C().P; var k = TIPI[t].key; P[k] = Array.isArray(P[k]) ? P[k] : []; return P[k]; }
function avviso() { return C().arch().avviso; }
function stato(d) { var g = C().days(d.scadenza); if (g === null) return 'senza'; if (g < 0) return 'scaduto'; return g <= avviso() ? 'urgente' : 'valido'; }
function giorniTxt(d) {
  var g = C().days(d.scadenza); if (g === null) return 'nessuna scadenza';
  if (g < 0) return 'scaduto da ' + (-g) + (g === -1 ? ' giorno' : ' giorni'); if (g === 0) return 'scade oggi';
  return 'tra ' + g + (g === 1 ? ' giorno' : ' giorni');
}
function riep(s) {
  var docs = Array.isArray(s.docs) ? s.docs : [], sc = 0, ur = 0;
  docs.forEach(function (d) { var x = stato(d); if (x === 'scaduto') sc++; else if (x === 'urgente') ur++; });
  var cls = sc ? 'st-scaduto' : ur ? 'st-urgente' : !docs.length ? 'st-prossimo' : 'st-ok';
  var txt = sc ? sc + (sc === 1 ? ' documento scaduto' : ' documenti scaduti') : ur ? ur + ' in scadenza' : !docs.length ? 'Nessun documento caricato' : docs.length + (docs.length === 1 ? ' documento in regola' : ' documenti in regola');
  return { docs: docs, sc: sc, ur: ur, cls: cls, txt: txt, sort: sc ? 0 : ur ? 1 : !docs.length ? 2 : 3 };
}
/* tutti i documenti di tutti i soggetti */
function tutti(tt) {
  var o = [];
  (tt || ['aut', 'dit']).forEach(function (t) { lista(t).forEach(function (s) { (s.docs || []).forEach(function (d) { o.push({ t: t, s: s, d: d, st: stato(d), g: C().days(d.scadenza) }); }); }); });
  o.sort(function (a, b) { if (a.g === null) return 1; if (b.g === null) return -1; return a.g - b.g; });
  return o;
}
/* riepilogo per la home */
function aggiornaAlert() {
  try {
    var items = tutti().filter(function (x) { return x.st === 'scaduto' || x.st === 'urgente'; }).map(function (x) {
      return { t: x.s.nome + ' – ' + (x.d.tipo || 'Documento'), s: x.st, g: giorniTxt(x.d), d: x.d.scadenza };
    });
    localStorage.setItem('piattaforma_alert_esterni', JSON.stringify({ n: tutti().length, items: items, ts: Date.now() }));
  } catch (e) { }
}


/* ---- cartelle di destinazione dei documenti (per ogni soggetto) */
function cartelle(s) {
  var o = {}; (s.cartelle || []).forEach(function (c) { if (c) o[c] = 1; }); (s.docs || []).forEach(function (d) { if (d.cartella) o[d.cartella] = 1; });
  return Object.keys(o).sort(function (a, b) { return a.localeCompare(b, 'it'); });
}
function perCartella(s) {
  var g = {}, ord = cartelle(s); ord.unshift('');
  (s.docs || []).forEach(function (d) { var k = d.cartella || ''; (g[k] = g[k] || []).push(d); });
  var sc = function (a, b) { var x = C().days(a.scadenza), y = C().days(b.scadenza); if (x === null) return y === null ? 0 : 1; if (y === null) return -1; return x - y; };
  return ord.filter(function (k) { return k !== '' || (g[''] || []).length || !ord.length; }).map(function (k) { return { nome: k, docs: (g[k] || []).slice().sort(sc) }; })
    .filter(function (x) { return x.nome !== '' || x.docs.length; });
}

/* ---- file (stesso archivio locale dei documenti) */
function odb() { return new Promise(function (ok, ko) { var r = indexedDB.open('archivio_ditta', 2); r.onupgradeneeded = function () { var n = r.result.objectStoreNames; if (!n.contains('files')) r.result.createObjectStore('files'); if (!n.contains('meta')) r.result.createObjectStore('meta'); }; r.onsuccess = function () { ok(r.result); }; r.onerror = function () { ko(r.error); }; }); }
function ftx(mode, fn) { return odb().then(function (d) { return new Promise(function (ok, ko) { var t = d.transaction('files', mode), req = fn(t.objectStore('files')); t.oncomplete = function () { ok(req && req.result); }; t.onerror = function () { ko(t.error); }; t.onabort = function () { ko(t.error); }; }); }); }
function fput(id, b) { return ftx('readwrite', function (s) { return s.put(b, id); }); }
function fget(id) { return ftx('readonly', function (s) { return s.get(id); }); }
function fdel(id) { return ftx('readwrite', function (s) { return s.delete(id); }).catch(function () { }); }

/* ---- viste */
function barra(tab) { return C().barra(tab); }
function rigaSogg(t, s) {
  var r = riep(s);
  return '<div class="row ' + r.cls + '" data-act="esapri" data-v="' + t + ':' + esc(s.id) + '" style="cursor:pointer"><div class="bar"></div><div class="rmain"><div class="rt">' + esc(s.nome) + '</div><div class="rs">' +
    esc([s.referente, s.piva ? 'P.IVA ' + s.piva : '', s.telefono].filter(Boolean).join(' · ') || '—') + '</div></div><div class="rd"><span>' + esc(r.txt) + '</span></div></div>';
}
function render(tab) {
  aggiornaAlert();
  if (tab === 'sca') return vistaScadenze();
  var T = TIPI[tab], L = lista(tab), h = barra(tab) + '<div class="dhead" style="align-items:center"><h1 style="flex:1">' + T.titolo + '</h1><button class="btn sec2" data-act="espdftutti" data-v="' + tab + '">PDF di tutti</button><button class="btn" data-act="esnuovo" data-v="' + tab + '">' + T.nuovo + '</button></div>';
  var urg = tutti([tab]).filter(function (x) { return x.st === 'scaduto' || x.st === 'urgente'; });
  if (urg.length) {
    h += '<div class="box"><h3>Scadenze – ' + T.titolo + '</h3><div class="list">' + urg.slice(0, 8).map(function (x) {
      return '<div class="row st-' + x.st + '" data-act="esapri" data-v="' + tab + ':' + esc(x.s.id) + '" style="cursor:pointer"><div class="bar"></div><div class="rmain"><div class="rt">' + esc(x.s.nome) + '</div><div class="rs">' + esc(x.d.tipo || 'Documento') + ' · ' + C().fmt(x.d.scadenza) + '</div></div><div class="rd"><span>' + esc(giorniTxt(x.d)) + '</span></div></div>';
    }).join('') + '</div>' + (urg.length > 8 ? '<p class="muted small" style="margin:8px 0 0">…e altre ' + (urg.length - 8) + '. Vedi tutto in «Scadenze».</p>' : '') + '</div>';
  }
  if (!L.length) { $('#main').innerHTML = h + '<div class="empty"><h3>Nessun elemento</h3><p>Aggiungi ' + (tab === 'aut' ? 'i lavoratori autonomi' : 'le ditte esterne') + ' e carica i loro documenti con la scadenza.</p><button class="btn" data-act="esnuovo" data-v="' + tab + '">' + T.nuovo + '</button></div>'; return; }
  var righe = L.slice().sort(function (a, b) { return riep(a).sort - riep(b).sort || a.nome.localeCompare(b.nome, 'it'); });
  $('#main').innerHTML = h + '<div class="list">' + righe.map(function (s) { return rigaSogg(tab, s); }).join('') + '</div>';
}
function vistaScadenze() {
  var all = tutti(), conta = { scaduto: 0, urgente: 0, valido: 0, senza: 0 };
  all.forEach(function (x) { conta[x.st]++; });
  var chip = function (k, lab, n) { return '<button class="chip' + (F === k ? ' on' : '') + '" data-act="esfiltro" data-v="' + k + '">' + lab + ' (' + n + ')</button>'; };
  var vis = all.filter(function (x) { return F === 'tutti' || x.st === F; });
  var h = barra('sca') + '<div class="dhead"><h1>Scadenze ditte esterne</h1></div><p class="muted small" style="margin:-6px 0 10px">Documenti di lavoratori autonomi e ditte esterne. Preavviso: ' + avviso() + ' giorni.</p>' +
    '<div class="chips">' + chip('tutti', 'Tutti', all.length) + chip('scaduto', 'Scaduti', conta.scaduto) + chip('urgente', 'In scadenza', conta.urgente) + chip('valido', 'Validi', conta.valido) + chip('senza', 'Senza data', conta.senza) + '</div>';
  if (!vis.length) { $('#main').innerHTML = h + '<div class="empty"><h3>' + (all.length ? 'Nessun documento in questo elenco' : 'Ancora nessun documento') + '</h3><p>' + (all.length ? '' : 'Apri «Lavoratori autonomi» o «Ditte esterne», aggiungi un soggetto e carica i suoi documenti.') + '</p></div>'; return; }
  $('#main').innerHTML = h + '<div class="list">' + vis.map(function (x) {
    var cls = x.st === 'scaduto' ? 'st-scaduto' : x.st === 'urgente' ? 'st-urgente' : x.st === 'valido' ? 'st-ok' : 'st-nodata';
    return '<div class="row ' + cls + '" data-act="esapri" data-v="' + x.t + ':' + esc(x.s.id) + '" style="cursor:pointer"><div class="bar"></div><div class="rmain"><div class="rt">' + esc(x.d.tipo || 'Documento') + '</div><div class="rs">' + esc(x.s.nome) + ' · ' + (x.t === 'aut' ? 'Autonomo' : 'Ditta esterna') + '</div></div><div class="rd"><span>' + (x.d.scadenza ? C().fmt(x.d.scadenza) + ' · ' : '') + esc(giorniTxt(x.d)) + '</span></div></div>';
  }).join('') + '</div>';
}
function trova(t, id) { return lista(t).filter(function (x) { return x.id === id; })[0]; }
function scheda(t, id) {
  var s = trova(t, id); if (!s) return; var T = TIPI[t];
  var kv = function (k, v, cp) { return v ? '<dt>' + k + '</dt><dd>' + esc(v) + '</dd>' + (cp ? '<button type="button" class="btn sec2 cp" data-act="cp" data-v="' + esc(v) + '">Copia</button>' : '<span></span>') : ''; };
  var docs = (s.docs || []).slice().sort(function (a, b) { var x = C().days(a.scadenza), y = C().days(b.scadenza); if (x === null) return 1; if (y === null) return -1; return x - y; });
  var pill = { scaduto: 'red', urgente: 'org', valido: 'grn', senza: '' };
  C().openModal('<h2>' + esc(s.nome) + '</h2><p class="muted" style="margin:-8px 0 12px">' + (t === 'aut' ? 'Lavoratore autonomo' : 'Ditta esterna') + '</p>' +
    '<dl class="dl">' + T.campi.map(function (c) { return kv(c[1], s[c[0]], c[0] !== 'note'); }).join('') + '</dl>' +
    '<h3 style="margin:4px 0 8px">Documenti</h3>' +
    (function () {
      var grp = perCartella(s); if (!grp.length) return '<p class="muted small">Nessun documento ancora.</p>';
      return grp.map(function (g) {
        return (g.nome || grp.length > 1 ? '<div style="margin:10px 0 4px;padding:6px 10px;background:rgba(120,140,220,.18);border-radius:8px;font-weight:700;display:flex;align-items:center;gap:8px"><span style="flex:1">📁 ' + esc(g.nome || 'Cartella principale') + ' <span class="muted small">(' + g.docs.length + ')</span></span>' + (g.nome ? '<button class="btn sm dng" data-act="cdel" data-v="' + t + ':' + esc(s.id) + '" data-id="' + esc(g.nome) + '">Elimina cartella</button>' : '') + '</div>' : '') +
          (g.docs.length ? '<div class="list" style="margin-bottom:8px">' + g.docs.map(function (d) {
            return '<div class="kv"><div style="cursor:default"><div class="k">' + esc(d.tipo || 'Documento') + (d.numero ? ' · n. ' + esc(d.numero) : '') + '</div><div class="v">' + (d.scadenza ? C().fmt(d.scadenza) + ' · ' + esc(giorniTxt(d)) : 'Nessuna scadenza') + '</div></div>' +
              '<div style="display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end">' + (d.file ? '<button class="btn sm sec2" data-act="dfile" data-v="' + t + ':' + esc(s.id) + ':' + esc(d.id) + '">Apri file</button>' : '') +
              '<button class="btn sm sec2" data-act="dmod" data-v="' + t + ':' + esc(s.id) + ':' + esc(d.id) + '">Modifica</button><button class="btn sm dng" data-act="ddel" data-v="' + t + ':' + esc(s.id) + ':' + esc(d.id) + '">Elimina</button></div></div>';
          }).join('') + '</div>' : '<p class="muted small" style="margin:0 0 8px">Cartella vuota.</p>');
      }).join('');
    })() +
    '<div class="bar-actions"><button class="btn sm" data-act="dnuovo" data-v="' + t + ':' + esc(s.id) + '">+ Documento</button><button class="btn sm sec2" data-act="cnuova" data-v="' + t + ':' + esc(s.id) + '">+ Cartella</button><button class="btn sm sec2" data-act="espdf" data-v="' + t + ':' + esc(s.id) + '">Scarica PDF</button><button class="btn sm sec2" data-act="esmod" data-v="' + t + ':' + esc(s.id) + '">Modifica dati</button></div>' +
    '<div class="foot" style="justify-content:space-between"><button class="btn dng sm" data-act="esdel" data-v="' + t + ':' + esc(s.id) + '">Elimina</button><button class="btn sec2" data-act="chiudi">Chiudi</button></div>');
}
function formSogg(t, s) {
  var T = TIPI[t], v = s || {};
  C().openModal('<h2>' + (s ? 'Modifica' : 'Nuovo') + ' · ' + T.sing + '</h2><form id="frm" novalidate>' + T.campi.map(function (c) {
    return '<label>' + c[1] + (c[3] ? '<textarea name="' + c[0] + '">' + esc(v[c[0]] || '') + '</textarea>' : '<input name="' + c[0] + '" value="' + esc(v[c[0]] || '') + '">') + '</label>';
  }).join('') + '<div class="foot"><button type="button" class="btn sec2" data-act="chiudi">Annulla</button><button class="btn" type="submit">Salva</button></div></form>');
  $('#frm').addEventListener('submit', function (ev) {
    ev.preventDefault(); var o = {}; T.campi.forEach(function (c) { o[c[0]] = $('#frm').elements[c[0]].value.trim(); });
    if (!o.nome) { C().toast('Scrivi il nome'); return; }
    var nuovo = !s;
    if (s) Object.keys(o).forEach(function (k) { s[k] = o[k]; }); else { o.id = C().uid(); o.docs = []; lista(t).push(o); s = o; }
    C().save(); C().toast('Salvato'); scheda(t, s.id);
  });
}
function formDoc(t, s, d) {
  var T = TIPI[t], v = d || { tipo: '', numero: '', scadenza: '', note: '' };
  C().openModal('<h2>' + (d ? 'Modifica documento' : 'Nuovo documento') + '</h2><p class="muted" style="margin:-8px 0 10px">' + esc(s.nome) + '</p><form id="frm" novalidate>' +
    '<label>Cartella di destinazione<select name="cartella" id="sel-cart"><option value="">Cartella principale</option>' + cartelle(s).map(function (c) { return '<option value="' + esc(c) + '"' + (c === (v.cartella || ui.ultCart && !d ? (v.cartella || ui.ultCart) : '') ? ' selected' : '') + '>' + esc(c) + '</option>'; }).join('') + '<option value="__nuova">+ Crea nuova cartella…</option></select></label><label id="nc-wrap" hidden>Nome della nuova cartella<input name="nuovacartella" placeholder="Es. Documenti 2026"></label>' +
    '<label>Tipo di documento<input name="tipo" list="dl-tipi" autocomplete="off" value="' + esc(v.tipo) + '" placeholder="Scegli o scrivi"><datalist id="dl-tipi">' + T.docs.map(function (x) { return '<option value="' + esc(x) + '">'; }).join('') + '</datalist></label>' +
    '<label>Numero (facoltativo)<input name="numero" value="' + esc(v.numero || '') + '"></label>' +
    '<label>Data di scadenza<input name="scadenza" type="date" value="' + esc(v.scadenza || '') + '"></label>' +
    '<label>Note<textarea name="note">' + esc(v.note || '') + '</textarea></label>' +
    '<label>' + (d && d.file ? 'Sostituisci il file (' + esc(d.file.name) + ')' : 'File (PDF o foto, facoltativo)') + '<input name="file" type="file" accept="application/pdf,image/*"></label>' +
    '<div class="foot" style="justify-content:space-between">' + (d ? '<button type="button" class="btn dng sm" data-act="ddel" data-v="' + t + ':' + esc(s.id) + ':' + esc(d.id) + '">Elimina</button>' : '<span></span>') +
    '<span style="display:flex;gap:8px"><button type="button" class="btn sec2" data-act="esapri" data-v="' + t + ':' + esc(s.id) + '">Annulla</button><button class="btn" type="submit">Salva</button></span></div></form>');
  $('#sel-cart').addEventListener('change', function () { $('#nc-wrap').hidden = this.value !== '__nuova'; if (this.value === '__nuova') $('#frm').elements.nuovacartella.focus(); });
  $('#frm').addEventListener('submit', function (ev) {
    ev.preventDefault(); var el = $('#frm').elements, tipo = el.tipo.value.trim();
    var cart = el.cartella.value; if (cart === '__nuova') { cart = el.nuovacartella.value.trim(); if (!cart) { C().toast('Scrivi il nome della nuova cartella'); return; } }
    if (!tipo) { C().toast('Scrivi il tipo di documento'); return; }
    var f = el.file.files && el.file.files[0], doc = d || { id: C().uid() };
    doc.tipo = tipo; doc.cartella = cart; if (!cart) delete doc.cartella; ui.ultCart = cart; doc.numero = el.numero.value.trim(); doc.scadenza = el.scadenza.value; doc.note = el.note.value.trim();
    var fine = function () { if (!d) { s.docs = s.docs || []; s.docs.push(doc); } C().save(); C().toast('Salvato'); scheda(t, s.id); };
    if (f) fput(doc.id, f).then(function () { doc.file = { name: f.name, type: f.type || 'application/octet-stream', size: f.size }; fine(); }, function () { C().toast('Non riesco a salvare il file su questo dispositivo'); });
    else fine();
  });
}


/* ---- PDF: scheda di un soggetto o di tutti, con cartelle, scadenze e (facoltativo) i file allegati */
var BLU = [26, 44, 128];
function l1(s) { return String(s == null ? '' : s).replace(/[^\x20-\x7e\xa0-\xff]/g, function (c) { return ({ '–': '-', '—': '-', '’': "'", '‘': "'", '“': '"', '”': '"', '€': 'EUR', '…': '...' })[c] || ''; }); }
function paginaEst(pdf, t, s, logo) {
  var L = 15, R = 195, y = 14, T = TIPI[t];
  if (logo) { var lh = 30, lw = lh * logo.w / logo.h; pdf.addImage(logo.d, 'PNG', L, y, lw, lh); }
  pdf.setFont('helvetica', 'bold'); pdf.setFontSize(15); pdf.setTextColor(BLU[0], BLU[1], BLU[2]); pdf.text('EDILIZIA CROCIONI snc', R, y + 12, { align: 'right' });
  pdf.setFont('helvetica', 'normal'); pdf.setFontSize(10); pdf.setTextColor(90, 100, 120); pdf.text(t === 'aut' ? 'Scheda lavoratore autonomo' : 'Scheda ditta esterna', R, y + 19, { align: 'right' });
  y = 52; pdf.setDrawColor(BLU[0], BLU[1], BLU[2]); pdf.setLineWidth(0.6); pdf.line(L, y - 4, R, y - 4);
  pdf.setFont('helvetica', 'bold'); pdf.setFontSize(20); pdf.setTextColor(20, 25, 45); pdf.text(l1(s.nome), L, y + 4); y += 12;
  T.campi.forEach(function (c) {
    if (c[0] === 'nome' || !s[c[0]]) return;
    var tx = pdf.splitTextToSize(l1(s[c[0]]), 120), h = tx.length * 5;
    if (y + h > 275) { pdf.addPage(); y = 20; }
    pdf.setFont('helvetica', 'bold'); pdf.setFontSize(10); pdf.setTextColor(90, 100, 120); pdf.text(l1(c[1]), L, y);
    pdf.setFont('helvetica', 'normal'); pdf.setTextColor(20, 25, 45); pdf.text(tx, L + 45, y); y += h + 1.5;
  });
  y += 6;
  var nuova = function (h) { if (y + h > 275) { pdf.addPage(); y = 20; } };
  pdf.setFont('helvetica', 'bold'); pdf.setFontSize(12); pdf.setTextColor(BLU[0], BLU[1], BLU[2]); pdf.text('DOCUMENTI E SCADENZE', L, y); pdf.setDrawColor(200, 205, 220); pdf.setLineWidth(0.3); pdf.line(L, y + 1.8, R, y + 1.8); y += 8;
  var grp = perCartella(s);
  if (!grp.length) { pdf.setFont('helvetica', 'normal'); pdf.setFontSize(10); pdf.setTextColor(110, 118, 140); pdf.text('Nessun documento caricato.', L, y); return; }
  var cols = [[L, 'Documento'], [92, 'Numero'], [128, 'Scadenza'], [152, 'Stato']];
  grp.forEach(function (g) {
    nuova(24); if (g.nome || grp.length > 1) { pdf.setFillColor(214, 222, 245); pdf.rect(L, y - 4.5, R - L, 6.8, 'F'); pdf.setFont('helvetica', 'bold'); pdf.setFontSize(10); pdf.setTextColor(BLU[0], BLU[1], BLU[2]); pdf.text(l1((g.nome || 'Cartella principale') + '  (' + g.docs.length + ')'), L + 1.5, y); y += 7; }
    pdf.setFont('helvetica', 'bold'); pdf.setFontSize(8.5); pdf.setTextColor(90, 100, 120); cols.forEach(function (c) { pdf.text(c[1], c[0] + 1.5, y); }); y += 4;
    g.docs.forEach(function (d, i) {
      var st = stato(d), col = st === 'scaduto' ? [200, 30, 30] : st === 'urgente' ? [210, 110, 0] : st === 'valido' ? [20, 130, 60] : [110, 118, 140];
      var a = pdf.splitTextToSize(l1(d.tipo || 'Documento'), 72), b = pdf.splitTextToSize(l1(d.numero || '-'), 30), c = pdf.splitTextToSize(l1(giorniTxt(d)), 42), n = Math.max(a.length, b.length, c.length), h = n * 4.6 + 2.6;
      nuova(h + 2); if (i % 2 === 0) { pdf.setFillColor(242, 244, 250); pdf.rect(L, y - 3.8, R - L, h, 'F'); }
      pdf.setFont('helvetica', 'bold'); pdf.setFontSize(9); pdf.setTextColor(20, 25, 45); pdf.text(a, cols[0][0] + 1.5, y);
      pdf.setFont('helvetica', 'normal'); pdf.text(b, cols[1][0] + 1.5, y); pdf.setFont('helvetica', 'bold'); pdf.text(d.scadenza ? C().fmt(d.scadenza) : '-', cols[2][0] + 1.5, y);
      pdf.setTextColor(col[0], col[1], col[2]); pdf.text(c, cols[3][0] + 1.5, y); y += h;
    });
    y += 3;
  });
}
function creaPdfEst(lista, allega) {
  return Promise.all([C().loadPdfLib(), C().logoData()]).then(function (v) {
    var pdf = new window.jspdf.jsPDF({ unit: 'mm', format: 'a4' }), logo = v[1];
    var inizi = []; lista.forEach(function (x, i) { if (i) pdf.addPage(); inizi.push(pdf.getNumberOfPages()); paginaEst(pdf, x.t, x.s, logo); }); pdf._inizi = inizi;
    var tot = pdf.getNumberOfPages(), o = new Date(), data = C().pad(o.getDate()) + '/' + C().pad(o.getMonth() + 1) + '/' + o.getFullYear();
    for (var k = 1; k <= tot; k++) { pdf.setPage(k); pdf.setFont('helvetica', 'normal'); pdf.setFontSize(8); pdf.setTextColor(130, 135, 150); pdf.setDrawColor(200, 205, 220); pdf.setLineWidth(0.3); pdf.line(15, 284, 195, 284); pdf.text('Edilizia Crocioni snc - Generato il ' + data, 15, 289); pdf.text('Pagina ' + k + ' di ' + tot, 195, 289, { align: 'right' }); }
    return pdf;
  });
}
function scaricaEst(lista, nomeFile, allega) {
  C().toast('Preparo il PDF...');
  creaPdfEst(lista).then(function (pdf) {
    if (!allega) { pdf.save(nomeFile); C().toast('PDF scaricato'); return; }
    var tot = pdf.getNumberOfPages(), gr = lista.map(function (x, i) { return { da: pdf._inizi[i], a: (i + 1 < lista.length ? pdf._inizi[i + 1] - 1 : tot), docs: (x.s.docs || []).filter(function (d) { return d.file; }).map(function (d) { return { id: d.id, tipo: d.tipo, intestatario: x.s.nome, file: d.file }; }) }; });
    C().toast('Aggiungo i file allegati...');
    return C().unisciPdf(pdf.output('blob'), null, gr).then(function (r) { C().scarica(r.blob, nomeFile); C().toast(r.saltati.length ? 'PDF scaricato, ma ' + r.saltati.length + ' file non inclusi' : 'PDF scaricato con i file allegati'); });
  }).catch(function () { C().toast('Per creare il PDF serve la connessione a internet'); });
}
function dialogoPdfEst(t, ids) {
  var T = TIPI[t], L = lista(t).slice().sort(function (a, b) { return a.nome.localeCompare(b.nome, 'it'); }), uno = ids && ids.length === 1;
  C().openModal('<h2>Scarica PDF</h2><p class="muted small" style="margin:-8px 0 10px">' + (uno ? esc(trova(t, ids[0]).nome) : 'Cumulativo: tutti i ' + (t === 'aut' ? 'lavoratori autonomi' : 'le ditte esterne') + ' (' + L.length + ')') + '. Per ognuno: dati, cartelle, documenti con scadenza.</p><form id="frm" novalidate>' +
    '<div class="checks" style="max-height:none;margin-bottom:12px"><label><input type="checkbox" name="allega" checked>Allega i file caricati (PDF e foto), dopo la scheda di ciascuno</label></div>' +
    '<div class="foot"><button type="button" class="btn sec2" data-act="chiudi">Annulla</button><button class="btn" type="submit">Scarica PDF</button></div></form>');
  $('#frm').addEventListener('submit', function (ev) {
    ev.preventDefault(); var al = $('#frm').elements.allega.checked; C().closeModal();
    var sel = uno ? [trova(t, ids[0])] : L; if (!sel.length) { C().toast('Nessun elemento'); return; }
    var oggi = new Date(), d = oggi.getFullYear() + '-' + C().pad(oggi.getMonth() + 1) + '-' + C().pad(oggi.getDate());
    var nm = uno ? sel[0].nome : (t === 'aut' ? 'Lavoratori-autonomi' : 'Ditte-esterne');
    if (!al) { scaricaEst(sel.map(function (s) { return { t: t, s: s }; }), nm.replace(/[^A-Za-z0-9]+/g, '-') + '-' + d + '.pdf', false); return; }
    scaricaEst(sel.map(function (s) { return { t: t, s: s }; }), nm.replace(/[^A-Za-z0-9]+/g, '-') + '-' + d + '.pdf', true);
  });
}

/* ---- azioni (registrate nel gestore di personale.js) */
function reg() {
  var A = C().ACT, sp = function (v) { return v.split(':'); };
  A.esnuovo = function (d) { formSogg(d.v, null); };
  A.esapri = function (d) { var p = sp(d.v); scheda(p[0], p[1]); };
  A.esmod = function (d) { var p = sp(d.v); formSogg(p[0], trova(p[0], p[1])); };
  A.esdel = function (d) {
    var p = sp(d.v), s = trova(p[0], p[1]);
    C().confermaElimina('Eliminare «' + s.nome + '» con tutti i suoi documenti e file? Non si può annullare.', function () {
      (s.docs || []).forEach(function (x) { if (x.file) fdel(x.id); });
      var k = TIPI[p[0]].key; C().P[k] = lista(p[0]).filter(function (x) { return x.id !== s.id; }); C().save(); C().toast('Eliminato');
    });
  };
  A.espdf = function (d) { var p = sp(d.v); dialogoPdfEst(p[0], [p[1]]); };
  A.espdftutti = function (d) { dialogoPdfEst(d.v, null); };
  A.cnuova = function (d) {
    var p = sp(d.v), s = trova(p[0], p[1]);
    C().openModal('<h2>Nuova cartella</h2><p class="muted" style="margin:-8px 0 10px">' + esc(s.nome) + '</p><form id="frm" novalidate><label>Nome della cartella<input name="n" placeholder="Es. Documenti 2026" autocomplete="off"></label><div class="foot"><button type="button" class="btn sec2" data-act="esapri" data-v="' + d.v + '">Annulla</button><button class="btn" type="submit">Crea</button></div></form>');
    $('#frm').elements.n.focus();
    $('#frm').addEventListener('submit', function (ev) { ev.preventDefault(); var n = $('#frm').elements.n.value.trim(); if (!n) return; s.cartelle = s.cartelle || []; if (s.cartelle.indexOf(n) < 0) s.cartelle.push(n); C().save(); C().toast('Cartella creata'); scheda(p[0], s.id); });
  };
  A.cdel = function (d) {
    var p = sp(d.v), s = trova(p[0], p[1]), nome = d.id, n = (s.docs || []).filter(function (x) { return x.cartella === nome; });
    C().confermaElimina('Eliminare la cartella «' + nome + '»' + (n.length ? ' con i suoi ' + n.length + ' documenti e file' : '') + '? Non si può annullare.', function () {
      n.forEach(function (x) { if (x.file) fdel(x.id); }); s.docs = (s.docs || []).filter(function (x) { return x.cartella !== nome; }); s.cartelle = (s.cartelle || []).filter(function (c) { return c !== nome; }); C().save(); C().toast('Cartella eliminata'); scheda(p[0], s.id);
    });
  };
  A.dnuovo = function (d) { var p = sp(d.v); formDoc(p[0], trova(p[0], p[1]), null); };
  A.dmod = function (d) { var p = sp(d.v), s = trova(p[0], p[1]); formDoc(p[0], s, (s.docs || []).filter(function (x) { return x.id === p[2]; })[0]); };
  A.ddel = function (d) {
    var p = sp(d.v), s = trova(p[0], p[1]), x = (s.docs || []).filter(function (z) { return z.id === p[2]; })[0];
    C().confermaElimina('Eliminare il documento «' + (x.tipo || 'Documento') + '» e il suo file?', function () {
      if (x.file) fdel(x.id); s.docs = s.docs.filter(function (z) { return z.id !== x.id; }); C().save(); C().toast('Eliminato'); scheda(p[0], s.id);
    });
  };
  A.dfile = function (d) {
    var p = sp(d.v), s = trova(p[0], p[1]), x = (s.docs || []).filter(function (z) { return z.id === p[2]; })[0];
    fget(x.id).then(function (b) {
      if (!b) { C().toast('Il file non è ancora su questo dispositivo: aspetta la sincronizzazione'); return; }
      var u = URL.createObjectURL(b); var w = window.open(u, '_blank'); if (!w) { var a = document.createElement('a'); a.href = u; a.download = x.file.name || 'documento'; a.click(); }
      setTimeout(function () { URL.revokeObjectURL(u); }, 60000);
    }, function () { C().toast('Non riesco ad aprire il file'); });
  };
  A.esfiltro = function (d) { F = d.v; vistaScadenze(); };
}
/* trascinare i file ovunque: sulla riga di un lavoratore/ditta, sulla sua scheda, sul modulo del documento */
function hasF(e) { var t = e.dataTransfer && e.dataTransfer.types; return t && Array.prototype.indexOf.call(t, 'Files') >= 0; }
function inFormDoc() { var f = $('#frm'); return f && f.elements && f.elements.file && f.elements.tipo && f.elements.cartella && !$('#modal').hidden; }
function bersaglio(e) {
  if (inFormDoc()) return { k: 'form' };
  var b = $('#modal:not([hidden]) [data-act="dnuovo"]'); if (b) return { k: 'scheda', v: b.getAttribute('data-v') };
  if ($('#modal:not([hidden]) .sheet')) return null;
  var r = e.target && e.target.closest ? e.target.closest('[data-act="esapri"]') : null; if (r) return { k: 'riga', v: r.getAttribute('data-v'), el: r };
  return { k: 'pagina' };
}
function evid(x, on) { var el = x && (x.el || $('#modal .sheet')); if (el) el.classList.toggle('dropsheet', !!on); }
var ultEv = null;
window.addEventListener('dragover', function (e) {
  if (!hasF(e)) return; var tg = bersaglio(e); if (!tg || $('#modal #fin')) return; e.preventDefault();
  if (ultEv && ultEv.el !== tg.el) evid(ultEv, false); ultEv = tg; evid(tg, tg.k !== 'pagina');
});
window.addEventListener('drop', function (e) {
  if (!hasF(e)) return; if ($('#modal #fin')) return; var tg = bersaglio(e); if (ultEv) evid(ultEv, false); ultEv = null; if (!tg) return;
  e.preventDefault(); var fl = e.dataTransfer.files; if (!fl || !fl.length) return;
  var mettiFile = function () { try { var dt = new DataTransfer(); dt.items.add(fl[0]); $('#frm').elements.file.files = dt.files; C().toast('File pronto: ' + fl[0].name); if (!$('#frm').elements.tipo.value) $('#frm').elements.tipo.focus(); } catch (x) { C().toast('Non riesco a leggere il file trascinato'); } };
  if (tg.k === 'form') { mettiFile(); return; }
  if (tg.k === 'pagina') { C().toast('Rilascia il file sul nome del lavoratore o della ditta'); return; }
  var p = tg.v.split(':'), s = trova(p[0], p[1]); if (!s) return;
  formDoc(p[0], s, null); mettiFile();
});
window.Esterni = { render: render, reg: reg, aggiorna: aggiornaAlert };
})();
