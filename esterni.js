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
var F = 'tutti';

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
  var T = TIPI[tab], L = lista(tab), h = barra(tab) + '<div class="dhead" style="align-items:center"><h1 style="flex:1">' + T.titolo + '</h1><button class="btn" data-act="esnuovo" data-v="' + tab + '">' + T.nuovo + '</button></div>';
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
    (docs.length ? '<div class="list" style="margin-bottom:12px">' + docs.map(function (d) {
      var st = stato(d);
      return '<div class="kv"><div style="cursor:default"><div class="k">' + esc(d.tipo || 'Documento') + (d.numero ? ' · n. ' + esc(d.numero) : '') + '</div><div class="v">' + (d.scadenza ? C().fmt(d.scadenza) + ' · ' + esc(giorniTxt(d)) : 'Nessuna scadenza') + '</div></div>' +
        '<div style="display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end">' + (d.file ? '<button class="btn sm sec2" data-act="dfile" data-v="' + t + ':' + esc(s.id) + ':' + esc(d.id) + '">Apri file</button>' : '') +
        '<button class="btn sm sec2" data-act="dmod" data-v="' + t + ':' + esc(s.id) + ':' + esc(d.id) + '">Modifica</button><button class="btn sm dng" data-act="ddel" data-v="' + t + ':' + esc(s.id) + ':' + esc(d.id) + '">Elimina</button></div>' +
        (pill[st] !== undefined ? '' : '') + '</div>';
    }).join('') + '</div>' : '<p class="muted small">Nessun documento ancora.</p>') +
    '<div class="bar-actions"><button class="btn sm" data-act="dnuovo" data-v="' + t + ':' + esc(s.id) + '">+ Documento</button><button class="btn sm sec2" data-act="esmod" data-v="' + t + ':' + esc(s.id) + '">Modifica dati</button></div>' +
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
    '<label>Tipo di documento<input name="tipo" list="dl-tipi" autocomplete="off" value="' + esc(v.tipo) + '" placeholder="Scegli o scrivi"><datalist id="dl-tipi">' + T.docs.map(function (x) { return '<option value="' + esc(x) + '">'; }).join('') + '</datalist></label>' +
    '<label>Numero (facoltativo)<input name="numero" value="' + esc(v.numero || '') + '"></label>' +
    '<label>Data di scadenza<input name="scadenza" type="date" value="' + esc(v.scadenza || '') + '"></label>' +
    '<label>Note<textarea name="note">' + esc(v.note || '') + '</textarea></label>' +
    '<label>' + (d && d.file ? 'Sostituisci il file (' + esc(d.file.name) + ')' : 'File (PDF o foto, facoltativo)') + '<input name="file" type="file" accept="application/pdf,image/*"></label>' +
    '<div class="foot" style="justify-content:space-between">' + (d ? '<button type="button" class="btn dng sm" data-act="ddel" data-v="' + t + ':' + esc(s.id) + ':' + esc(d.id) + '">Elimina</button>' : '<span></span>') +
    '<span style="display:flex;gap:8px"><button type="button" class="btn sec2" data-act="esapri" data-v="' + t + ':' + esc(s.id) + '">Annulla</button><button class="btn" type="submit">Salva</button></span></div></form>');
  $('#frm').addEventListener('submit', function (ev) {
    ev.preventDefault(); var el = $('#frm').elements, tipo = el.tipo.value.trim();
    if (!tipo) { C().toast('Scrivi il tipo di documento'); return; }
    var f = el.file.files && el.file.files[0], doc = d || { id: C().uid() };
    doc.tipo = tipo; doc.numero = el.numero.value.trim(); doc.scadenza = el.scadenza.value; doc.note = el.note.value.trim();
    var fine = function () { if (!d) { s.docs = s.docs || []; s.docs.push(doc); } C().save(); C().toast('Salvato'); scheda(t, s.id); };
    if (f) fput(doc.id, f).then(function () { doc.file = { name: f.name, type: f.type || 'application/octet-stream', size: f.size }; fine(); }, function () { C().toast('Non riesco a salvare il file su questo dispositivo'); });
    else fine();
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
/* trascina un file sulla scheda aperta per aggiungere un documento */
window.addEventListener('dragover', function (e) { var b = document.querySelector('#modal [data-act="dnuovo"]'); if (b && e.dataTransfer && Array.prototype.indexOf.call(e.dataTransfer.types || [], 'Files') >= 0) e.preventDefault(); });
window.addEventListener('drop', function (e) {
  var b = document.querySelector('#modal [data-act="dnuovo"]'); if (!b || !e.dataTransfer || !e.dataTransfer.files.length) return;
  e.preventDefault(); var p = b.getAttribute('data-v').split(':'), s = trova(p[0], p[1]); if (!s) return;
  formDoc(p[0], s, null);
  try { $('#frm').elements.file.files = e.dataTransfer.files; var nm = e.dataTransfer.files[0].name.replace(/\.[^.]+$/, ''); if (!$('#frm').elements.tipo.value) $('#frm').elements.tipo.focus(); C().toast('File pronto: ' + e.dataTransfer.files[0].name); } catch (x) { }
});
window.Esterni = { render: render, reg: reg, aggiorna: aggiornaAlert };
})();
