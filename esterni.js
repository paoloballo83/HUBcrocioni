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
    campi: [['nome', 'Nome e cognome', 1], ['ditta', 'Nome della ditta (se diverso dal nominativo)'], ['piva', 'Partita IVA'], ['cf', 'Codice fiscale'], ['nascita', 'Data di nascita', 0, 0, 'd'], ['luogo_nascita', 'Luogo di nascita'], ['indirizzo', 'Indirizzo (via e numero)'], ['comune', 'CAP, comune e provincia'], ['telefono', 'Telefono'], ['email', 'E-mail'], ['pec', 'PEC'], ['cciaa', 'Iscrizione CCIAA / REA'], ['ateco', 'Codice ATECO'], ['inps', 'Posizione INPS / INAIL'], ['iban', 'IBAN'], ['comm_nome', 'Commercialista / consulente (nome)'], ['comm_email', 'E-mail del commercialista'], ['comm_tel', 'WhatsApp / telefono del commercialista'], ['note', 'Note', 0, 1]] },
  dit: { key: 'ditte', titolo: 'Ditte esterne', sing: 'ditta', nuovo: '+ Ditta',
    docs: ['DURC', 'Visura camerale', 'Assicurazione RCT/RCO', 'Idoneità tecnico-professionale', 'DVR / POS', 'Patente a crediti', 'Formazione lavoratori', 'Idoneità sanitaria lavoratori', 'Elenco lavoratori (UNILAV)', 'Altro'],
    campi: [['nome', 'Ragione sociale', 1], ['piva', 'Partita IVA'], ['cf', 'Codice fiscale'], ['sede', 'Sede legale (via e numero)'], ['comune', 'CAP, comune e provincia'], ['referente', 'Nominativo della persona (titolare / referente)'], ['telefono', 'Telefono'], ['email', 'E-mail'], ['pec', 'PEC'], ['cciaa', 'Iscrizione CCIAA / REA'], ['ateco', 'Codice ATECO'], ['ccnl', 'CCNL applicato'], ['inps', 'Posizione INPS / INAIL'], ['cassa', 'Cassa edile'], ['iban', 'IBAN'], ['comm_nome', 'Commercialista / consulente (nome)'], ['comm_email', 'E-mail del commercialista'], ['comm_tel', 'WhatsApp / telefono del commercialista'], ['note', 'Note', 0, 1]] }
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

/* documenti mancanti = cartelle create e ancora vuote (ogni cartella corrisponde a un documento richiesto) */
function mancanti(t, s) {
  var ha = {}; (s.docs || []).forEach(function (d) { if (d.cartella) ha[d.cartella] = 1; });
  return cartelle(s).filter(function (c) { return !ha[c]; });
}
/* documenti essenziali: se non c'è nessun documento di quel tipo, risultano MANCANTI */
var ESS = {
  aut: [['DURC / iscrizione CCIAA', /durc|cciaa/i], ['Visura camerale', /visura/i]],
  dit: [['DURC', /durc/i], ['Visura camerale', /visura/i]]
};
/* mancanti = cartelle ancora vuote + DURC e visura se non c'è nessun documento (né cartella vuota) con quel nome */
function essMancanti(t, s) {
  var docs = Array.isArray(s.docs) ? s.docs : [], vuote = mancanti(t, s), o = vuote.slice();
  ESS[t].forEach(function (e) { if (!docs.some(function (d) { return e[1].test(d.tipo || '') || e[1].test(d.cartella || ''); }) && !vuote.some(function (c) { return e[1].test(c); })) o.push(e[0]); });
  return o;
}
/* mail già inviata: "inviata oggi / ieri / 2 giorni fa" */
function faTxt(iso) { var g = Math.floor((Date.now() - new Date(iso).getTime()) / 86400000); return g <= 0 ? 'oggi' : g === 1 ? 'ieri' : g + ' giorni fa'; }
function mailTxt(s) { var m = s.ult_mail; return m && m.t ? 'Mail inviata ' + faTxt(m.t) + (m.via ? ' (' + m.via + ')' : '') : ''; }
function richiesti(t, s) {
  var o = []; essMancanti(t, s).forEach(function (n) { o.push({ k: 'm:' + n, t: n, m: 'documento mancante' }); });
  (s.docs || []).forEach(function (d) { var z = stato(d); if (z === 'scaduto' || z === 'urgente') o.push({ k: 'd:' + d.id, t: d.tipo || 'Documento', m: giorniTxt(d) + (d.scadenza ? ' (scadenza ' + C().fmt(d.scadenza) + ')' : '') }); });
  return o;
}
function riep(s, t) {
  var docs = Array.isArray(s.docs) ? s.docs : [], sc = 0, ur = 0, man = t ? essMancanti(t, s) : [];
  docs.forEach(function (d) { var x = stato(d); if (x === 'scaduto') sc++; else if (x === 'urgente') ur++; });
  var cls = (sc || man.length) ? 'st-scaduto' : ur ? 'st-urgente' : !docs.length ? 'st-prossimo' : 'st-ok';
  var parti = [];
  if (sc) parti.push(sc + (sc === 1 ? ' documento scaduto' : ' documenti scaduti'));
  if (ur) parti.push(ur + ' in scadenza');
  if (man.length) parti.push('Mancano: ' + man.slice(0, 2).join(', ') + (man.length > 2 ? ' e altri ' + (man.length - 2) : ''));
  if (man.length && t && mailTxt(s)) parti.push(mailTxt(s).replace(/ \(.*\)$/, ''));
  if (!parti.length) parti.push(!docs.length ? 'Nessun documento caricato' : docs.length + (docs.length === 1 ? ' documento in regola' : ' documenti in regola'));
  return { docs: docs, sc: sc, ur: ur, man: man, cls: cls, txt: parti.join(' · '), sort: sc ? 0 : ur ? 1 : (!docs.length || man.length) ? 2 : 3 };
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
    var oggi = new Date().toISOString().slice(0, 10);
    ['aut', 'dit'].forEach(function (t) { lista(t).forEach(function (s) { essMancanti(t, s).forEach(function (n) { items.push({ t: s.nome + ' – manca ' + n, s: 'scaduto', g: 'documento mancante' + (s.ult_mail && s.ult_mail.t ? ', ' + mailTxt(s).charAt(0).toLowerCase() + mailTxt(s).slice(1).replace(/ \(.*\)$/, '') : ''), d: oggi, u: 'personale.html#mail=' + t + ':' + s.id }); }); }); });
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
function fgetOn(id) { return (window.HubSync && HubSync.prendi) ? HubSync.prendi(id) : fget(id); }
function fget(id) { return ftx('readonly', function (s) { return s.get(id); }); }
function fdel(id) { return ftx('readwrite', function (s) { return s.delete(id); }).catch(function () { }); }

/* ---- viste */
function barra(tab) { return C().barra(tab); }
function rigaSogg(t, s) {
  var r = riep(s, t);
  return '<div class="row ' + r.cls + '" data-act="esapri" data-v="' + t + ':' + esc(s.id) + '" style="cursor:pointer"><div class="bar"></div><div class="rmain"><div class="rt">' + esc(s.nome) + '</div><div class="rs">' +
    esc([s.ditta, s.referente, s.piva ? 'P.IVA ' + s.piva : '', s.telefono].filter(Boolean).join(' · ') || '—') + '</div></div><div class="rd"><span>' + esc(r.txt).replace(/(Mancano?: [^·]*)/, '<b style="color:#ff5c5c">$1</b>') + '</span></div></div>';
}
function render(tab) {
  aggiornaAlert();
  if (V && V.t !== tab) V = null;
  if (V) return renderScheda();
  if (tab === 'sca') return vistaScadenze();
  var T = TIPI[tab], L = lista(tab), h = barra(tab) + '<div class="dhead" style="align-items:center"><h1 style="flex:1">' + T.titolo + '</h1><button class="btn sec2" data-act="espdftutti" data-v="' + tab + '">PDF di tutti</button><button class="btn" data-act="esnuovo" data-v="' + tab + '">' + T.nuovo + '</button></div>';
  var urg = tutti([tab]).filter(function (x) { return x.st === 'scaduto' || x.st === 'urgente'; });
  if (urg.length) {
    h += '<div class="box"><h3>Scadenze – ' + T.titolo + '</h3><div class="list">' + urg.slice(0, 8).map(function (x) {
      return '<div class="row st-' + x.st + '" data-act="esapri" data-v="' + tab + ':' + esc(x.s.id) + '" style="cursor:pointer"><div class="bar"></div><div class="rmain"><div class="rt">' + esc(x.s.nome) + '</div><div class="rs">' + esc(x.d.tipo || 'Documento') + ' · ' + C().fmt(x.d.scadenza) + '</div></div><div class="rd"><span>' + esc(giorniTxt(x.d)) + '</span></div></div>';
    }).join('') + '</div>' + (urg.length > 8 ? '<p class="muted small" style="margin:8px 0 0">…e altre ' + (urg.length - 8) + '. Vedi tutto in «Scadenze».</p>' : '') + '</div>';
  }
  if (!L.length) { $('#main').innerHTML = h + '<div class="empty"><h3>Nessun elemento</h3><p>Aggiungi ' + (tab === 'aut' ? 'i lavoratori autonomi' : 'le ditte esterne') + ' e carica i loro documenti con la scadenza.</p><button class="btn" data-act="esnuovo" data-v="' + tab + '">' + T.nuovo + '</button></div>'; return; }
  var righe = L.slice().sort(function (a, b) { return riep(a, tab).sort - riep(b, tab).sort || a.nome.localeCompare(b.nome, 'it'); });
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
var V = null; // soggetto aperto: { t, id, cart }
function scheda(t, id, cart) {
  var s = trova(t, id); if (!s) return;
  V = { t: t, id: id, cart: cart !== undefined ? cart : (V && V.id === id ? V.cart : '') };
  C().closeModal(); C().go(t);
}
var FOLDER = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7a2 2 0 012-2h4l2 2h8a2 2 0 012 2v8a2 2 0 01-2 2H5a2 2 0 01-2-2z"/></svg>';
function valCampo(c, s) { var v = s[c[0]]; return v ? (c[4] === 'd' ? C().fmt(v) : v) : ''; }
function renderScheda() {
  var s = trova(V.t, V.id); if (!s) { V = null; return render(V && V.t || 'aut'); }
  var t = V.t, T = TIPI[t], sv = t + ':' + esc(s.id), docs = s.docs || [], cart = V.cart, ca = cartelle(s);
  if (cart && ca.indexOf(cart) < 0) { cart = V.cart = ''; }
  var qui = docs.filter(function (d) { return (d.cartella || '') === cart; }).sort(function (a, b) { var x = C().days(a.scadenza), y = C().days(b.scadenza); if (x === null) return y === null ? 0 : 1; if (y === null) return -1; return x - y; });
  var conta = function (lst) { var sc = 0, ur = 0; lst.forEach(function (d) { var z = stato(d); if (z === 'scaduto') sc++; else if (z === 'urgente') ur++; }); return { sc: sc, ur: ur }; };
  var tot = conta(docs), kv = function (c) { var v = valCampo(c, s); return v ? '<dt>' + esc(c[1]) + '</dt><dd>' + esc(v) + '</dd>' + (c[0] !== 'note' ? '<button type="button" class="btn sec2 cp" data-act="cp" data-v="' + esc(v) + '">Copia</button>' : '<span></span>') : ''; };
  var h = C().barra(t) + '<div class="bar-actions" style="margin:0 0 10px"><button class="btn sm sec2" data-act="esindietro" data-v="' + t + '">← ' + T.titolo + '</button>' + (cart ? '<button class="btn sm sec2" data-act="ecart" data-v="' + sv + '" data-id="">← ' + esc(s.nome) + '</button>' : '') + '</div>' +
    '<div class="dhead" style="align-items:center;flex-wrap:wrap;gap:8px"><h1 style="flex:1;min-width:200px">' + esc(s.nome) + (cart ? ' <span class="muted" style="font-size:.6em">› ' + esc(cart) + '</span>' : '') + '</h1>' +
    '<button class="btn" data-act="dnuovo" data-v="' + sv + '">+ Documento</button>' + (cart ? '' : '<button class="btn sec2" data-act="cnuova" data-v="' + sv + '">+ Cartella</button>') + '<button class="btn sec2" data-act="espdf" data-v="' + sv + '">Scarica PDF</button></div>' +
    '<p class="muted small" style="margin:-4px 0 12px">' + (t === 'aut' ? 'Lavoratore autonomo' + (s.ditta ? ' · ditta ' + esc(s.ditta) : '') : 'Ditta esterna' + (s.referente ? ' · ' + esc(s.referente) : '')) + ' · ' + docs.length + (docs.length === 1 ? ' documento' : ' documenti') + (tot.sc ? ' · <b style="color:#ff8f8f">' + tot.sc + ' scaduti</b>' : '') + (tot.ur ? ' · <b style="color:#ffb066">' + tot.ur + ' in scadenza</b>' : '') + '</p>';
  var man = mancanti(t, s), prob = docs.filter(function (d) { var z = stato(d); return z === 'scaduto' || z === 'urgente'; }).sort(function (x, y) { return C().days(x.scadenza) - C().days(y.scadenza); });
  if (man.length) h += '<div class="banner red" style="margin-bottom:12px"><div class="bt">Manca il documento in ' + (man.length === 1 ? 'questa cartella' : 'queste ' + man.length + ' cartelle') + '<small>' + esc(man.join(', ')) + '</small></div></div><div class="bar-actions" style="margin:-4px 0 12px">' + man.map(function (x) { return '<button class="btn sm sec2" data-act="dcart" data-v="' + sv + '" data-id="' + esc(x) + '">+ ' + esc(x) + '</button>'; }).join('') + '</div>';
  if (prob.length) h += '<div class="banner ' + (prob.some(function (d) { return stato(d) === 'scaduto'; }) ? 'red' : 'org') + '" style="margin-bottom:12px"><div class="bt">Scadenze da controllare (' + prob.length + ')<small>' + prob.slice(0, 6).map(function (d) { return esc((d.cartella ? d.cartella + ': ' : '') + (d.tipo || 'Documento') + ' – ' + giorniTxt(d)); }).join('<br>') + (prob.length > 6 ? '<br>…e altre ' + (prob.length - 6) : '') + '</small></div></div>';
  var rich = richiesti(t, s);
  if (!cart && rich.length) h += '<div class="box"><h3 style="margin:0 0 8px">Documenti da richiedere (' + rich.length + ')</h3><ul style="margin:0 0 10px;padding-left:18px">' + rich.map(function (r) { return '<li>' + esc(r.t) + ' <span class="small" style="' + (r.m === 'documento mancante' ? 'color:#ff5c5c;font-weight:700' : 'color:#aab6dd') + '">– ' + esc(r.m) + '</span></li>'; }).join('') + '</ul>' + (mailTxt(s) ? '<p style="margin:0 0 10px;color:#7be8a4;font-weight:700">&#9993; ' + esc(mailTxt(s)) + ' &middot; ' + esc(new Date(s.ult_mail.t).toLocaleDateString('it-IT')) + '</p>' : '') + '<p class="muted small" style="margin:0 0 10px">' + (s.comm_email ? 'Commercialista: ' + esc((s.comm_nome ? s.comm_nome + ' · ' : '') + s.comm_email) : 'E-mail del commercialista non ancora inserita: la scrivi nella finestra che si apre e resta salvata.') + '</p><div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn" data-act="esmail" data-v="' + sv + '">Prepara e-mail al commercialista</button>' + (s.ult_mail && s.ult_mail.t ? '<button class="btn sec2" data-act="esmsegna" data-v="' + sv + '">Cambia la data della mail</button><button class="btn sec2" data-act="esmtogli" data-v="' + sv + '">Togli il segno «mail inviata»</button>' : '<button class="btn sec2" data-act="esmsegna" data-v="' + sv + '">Segna: mail già inviata</button>') + '</div></div>';
  if (!cart) {
    h += '<div class="box"><div style="display:flex;align-items:center;gap:8px;margin-bottom:8px"><h3 style="margin:0;flex:1">Dati</h3><button class="btn sm sec2" data-act="esmod" data-v="' + sv + '">Modifica dati</button></div>' +
      (T.campi.some(function (c) { return valCampo(c, s); }) ? '<dl class="dl">' + T.campi.map(kv).join('') + '</dl>' : '<p class="muted small">Nessun dato inserito.</p>') + '</div>';
    h += '<h3 style="margin:14px 0 8px">Cartelle</h3><div class="cgrid">' + ca.map(function (c) {
      var l = docs.filter(function (d) { return d.cartella === c; }), k = conta(l);
      return '<button class="ctile' + (k.sc ? ' rosso' : k.ur ? ' arancio' : '') + '" data-act="ecart" data-v="' + sv + '" data-id="' + esc(c) + '">' + FOLDER + '<span class="cname">' + esc(c) + '</span><span class="cinfo">' + l.length + (l.length === 1 ? ' documento' : ' documenti') + '</span>' + (k.sc ? '<span class="cbadge r">' + k.sc + '</span>' : k.ur ? '<span class="cbadge o">' + k.ur + '</span>' : '') + '</button>';
    }).join('') + '<button class="ctile nuova" data-act="cnuova" data-v="' + sv + '"><span class="plus">+</span><span class="cname">Nuova cartella</span></button></div>';
  }
  h += '<h3 style="margin:14px 0 8px">' + (cart ? esc(cart) : 'Documenti fuori cartella') + ' <span class="muted small">(' + qui.length + ')</span></h3>';
  h += qui.length ? '<div class="list" style="margin-bottom:12px">' + qui.map(function (d) {
    var z = stato(d), cls = z === 'scaduto' ? 'st-scaduto' : z === 'urgente' ? 'st-urgente' : z === 'valido' ? 'st-ok' : 'st-nodata', dv = sv + ':' + esc(d.id);
    return '<div class="row ' + cls + '"><div class="bar"></div><div class="rmain"><div class="rt">' + esc(d.tipo || 'Documento') + (d.file ? ' 📎' : '') + '</div><div class="rs">' + (d.numero ? 'n. ' + esc(d.numero) + ' · ' : '') + (d.ente ? esc(d.ente) + ' · ' : '') + (d.scadenza ? 'scade il ' + C().fmt(d.scadenza) : 'senza scadenza') + '</div></div>' +
      '<div class="rd" style="flex-direction:column;align-items:flex-end;gap:6px"><span>' + esc(giorniTxt(d)) + '</span><div style="display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end">' + (d.file ? '<button class="btn sm sec2" data-act="dfile" data-v="' + dv + '">Apri file</button>' : '') + '<button class="btn sm sec2" data-act="dmod" data-v="' + dv + '">Modifica</button><button class="btn sm dng" data-act="ddel" data-v="' + dv + '">Elimina</button></div></div></div>';
  }).join('') + '</div>' : '<p class="muted small">' + (cart ? 'Cartella vuota: trascina qui i file o premi «+ Documento».' : 'Nessun documento fuori cartella.') + '</p>';
  h += '<div class="bar-actions" style="margin-top:14px">' + (cart ? '<button class="btn dng sm" data-act="cdel" data-v="' + sv + '" data-id="' + esc(cart) + '">Elimina cartella</button>' : '<button class="btn dng sm" data-act="esdel" data-v="' + sv + '">Elimina ' + T.sing + '</button>') + '</div>';
  $('#main').innerHTML = h;
}
function formSogg(t, s) {
  var T = TIPI[t], v = s || {};
  C().openModal('<h2>' + (s ? 'Modifica' : 'Nuovo') + ' · ' + T.sing + '</h2><form id="frm" novalidate>' + T.campi.map(function (c) {
    return '<label>' + c[1] + (c[3] ? '<textarea name="' + c[0] + '">' + esc(v[c[0]] || '') + '</textarea>' : '<input' + (c[4] === 'd' ? ' type="date"' : '') + ' name="' + c[0] + '" value="' + esc(v[c[0]] || '') + '">') + '</label>';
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
  var T = TIPI[t], v = d || { tipo: ui.tipoPre || '', numero: '', ente: '', emissione: '', scadenza: '', note: '' }; ui.tipoPre = ''; var pre = d ? (d.cartella || '') : (ui.ultCart != null ? ui.ultCart : (V && V.id === s.id ? V.cart : ''));
  C().openModal('<h2>' + (d ? 'Modifica documento' : 'Nuovo documento') + '</h2><p class="muted" style="margin:-8px 0 10px">' + esc(s.nome) + '</p><form id="frm" novalidate>' +
    '<label>' + (d && d.file ? 'Sostituisci il file (' + esc(d.file.name) + ')' : 'File (PDF o foto): lo leggo io e compilo i campi') + '<input name="file" type="file" accept="application/pdf,image/*"></label><div class="aistat" id="aistat" hidden></div>' +
    '<label>Cartella di destinazione<select name="cartella" id="sel-cart"><option value="">Cartella principale (fuori cartella)</option>' + cartelle(s).map(function (c) { return '<option value="' + esc(c) + '"' + (c === pre ? ' selected' : '') + '>' + esc(c) + '</option>'; }).join('') + '</select></label>' +
    '<label>Tipo di documento<input name="tipo" list="dl-tipi" autocomplete="off" value="' + esc(v.tipo) + '" placeholder="Scegli o scrivi"><datalist id="dl-tipi">' + T.docs.map(function (x) { return '<option value="' + esc(x) + '">'; }).join('') + '</datalist></label>' +
    '<div class="fgrid"><label>Numero<input name="numero" value="' + esc(v.numero || '') + '"></label><label>Rilasciato da<input name="ente" value="' + esc(v.ente || '') + '"></label></div>' +
    '<div class="fgrid"><label>Data emissione<input name="emissione" type="date" value="' + esc(v.emissione || '') + '"></label><label>Data di scadenza<input name="scadenza" type="date" value="' + esc(v.scadenza || '') + '"></label></div>' +
    '<label>Note<textarea name="note">' + esc(v.note || '') + '</textarea></label>' +
    '<div class="foot" style="justify-content:space-between">' + (d ? '<button type="button" class="btn dng sm" data-act="ddel" data-v="' + t + ':' + esc(s.id) + ':' + esc(d.id) + '">Elimina</button>' : '<span></span>') +
    '<span style="display:flex;gap:8px"><button type="button" class="btn sec2" data-act="esapri" data-v="' + t + ':' + esc(s.id) + '">Annulla</button><button class="btn" type="submit">Salva</button></span></div></form>');
  var f = $('#frm'), st = $('#aistat');
  var say = function (cls, tx) { st.hidden = false; st.className = 'aistat ' + cls; st.textContent = tx; };
  f.elements.file.addEventListener('change', function () {
    var file = f.elements.file.files && f.elements.file.files[0]; if (!file || !window.leggiDocumentoAI) return;
    var key = ''; try { key = localStorage.getItem('archivio_ditta_apikey') || ''; } catch (x) { }
    if (!key) { say('', 'Lettura automatica non attiva: compila a mano (o inserisci la chiave API in Archivio Ditta › Altro).'); return; }
    say('', 'Leggo il documento…');
    window.leggiDocumentoAI(file, T.docs).then(function (r) {
      if (!document.body.contains(f)) return;
      var set = function (k, val) { var el = f.elements[k]; if (el && val && !el.value) el.value = val; }, okd = function (x) { return /^\d{4}-\d{2}-\d{2}$/.test(x || '') ? x : ''; };
      set('tipo', r.tipo); set('numero', r.numero); set('ente', r.ente); set('emissione', okd(r.data_emissione)); set('scadenza', okd(r.data_scadenza)); set('note', r.note);
      say('ok', 'Dati letti dal documento: controlla prima di salvare.' + (r.intestatario ? ' Intestatario: ' + r.intestatario + '.' : ''));
    }).catch(function (x) { if (document.body.contains(f)) say('err', 'Lettura non riuscita: ' + (x.message === 'nokey' ? 'chiave API mancante' : x.message) + '. Compila a mano.'); });
  });
  f.addEventListener('submit', function (ev) {
    ev.preventDefault(); var el = f.elements, tipo = el.tipo.value.trim();
    if (!tipo) { C().toast('Scrivi il tipo di documento'); return; }
    var cart = el.cartella.value;
    var fl = el.file.files && el.file.files[0], doc = d || { id: C().uid() };
    doc.tipo = tipo; doc.cartella = cart; if (!cart) delete doc.cartella; ui.ultCart = null;
    doc.numero = el.numero.value.trim(); doc.ente = el.ente.value.trim(); doc.emissione = el.emissione.value; doc.scadenza = el.scadenza.value; doc.note = el.note.value.trim();
    var fine = function () { if (!d) { s.docs = s.docs || []; s.docs.push(doc); } if (cart && (s.cartelle || []).indexOf(cart) < 0 && cartelle(s).indexOf(cart) < 0) { s.cartelle = s.cartelle || []; s.cartelle.push(cart); } C().toast('Salvato'); V = { t: t, id: s.id, cart: cart }; C().closeModal(); C().save(); };
    if (fl) fput(doc.id, fl).then(function () { doc.file = { name: fl.name, type: fl.type || 'application/octet-stream', size: fl.size }; fine(); }, function () { C().toast('Non riesco a salvare il file su questo dispositivo'); });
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
    var lab = pdf.splitTextToSize(l1(String(c[1]).replace(/\s*\(.*?\)\s*/g, ' ').trim()), 52), tx = pdf.splitTextToSize(l1(c[4] === 'd' ? C().fmt(s[c[0]]) : s[c[0]]), 120), h = Math.max(lab.length, tx.length) * 5;
    if (y + h > 275) { pdf.addPage(); y = 20; }
    pdf.setFont('helvetica', 'bold'); pdf.setFontSize(10); pdf.setTextColor(90, 100, 120); pdf.text(lab, L, y);
    pdf.setFont('helvetica', 'normal'); pdf.setTextColor(20, 25, 45); pdf.text(tx, L + 58, y); y += h + 1.5;
  });
  y += 6;
  var nuova = function (h) { if (y + h > 275) { pdf.addPage(); y = 20; } };
  var manc = mancanti(t, s);
  if (manc.length) {
    pdf.setFont('helvetica', 'bold'); pdf.setFontSize(12); pdf.setTextColor(200, 30, 30); pdf.text('DOCUMENTI MANCANTI (cartelle vuote)', L, y); pdf.setDrawColor(200, 205, 220); pdf.setLineWidth(0.3); pdf.line(L, y + 1.8, R, y + 1.8); y += 8;
    pdf.setFont('helvetica', 'normal'); pdf.setFontSize(10); pdf.setTextColor(20, 25, 45);
    manc.forEach(function (x) { nuova(7); pdf.text('- ' + l1(x), L + 2, y); y += 5.5; });
    y += 6;
  }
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
    var pdf = new window.jspdf.jsPDF({ unit: 'mm', format: 'a4', compress: true }), logo = v[1];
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
  A.esapri = function (d) { var p = sp(d.v); scheda(p[0], p[1], ''); };
  A.esmod = function (d) { var p = sp(d.v); formSogg(p[0], trova(p[0], p[1])); };
  A.esdel = function (d) {
    var p = sp(d.v), s = trova(p[0], p[1]);
    C().confermaElimina('Eliminare «' + s.nome + '» con tutti i suoi documenti e file? Non si può annullare.', function () {
      (s.docs || []).forEach(function (x) { if (x.file) fdel(x.id); });
      V = null; var k = TIPI[p[0]].key; C().P[k] = lista(p[0]).filter(function (x) { return x.id !== s.id; }); C().save(); C().toast('Eliminato');
    });
  };
  A.esindietro = function (d) { V = null; C().go(d.v || 'aut'); };
  A.ecart = function (d) { var p = sp(d.v); scheda(p[0], p[1], d.id || ''); };
  A.dcart = function (d) { var p = sp(d.v); ui.ultCart = d.id; ui.tipoPre = d.id; formDoc(p[0], trova(p[0], p[1]), null); };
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
      n.forEach(function (x) { if (x.file) fdel(x.id); }); s.docs = (s.docs || []).filter(function (x) { return x.cartella !== nome; }); s.cartelle = (s.cartelle || []).filter(function (c) { return c !== nome; }); C().save(); C().toast('Cartella eliminata'); scheda(p[0], s.id, '');
    });
  };
  A.dnuovo = function (d) { var p = sp(d.v); ui.ultCart = null; ui.tipoPre = d.id || ''; formDoc(p[0], trova(p[0], p[1]), null); };
  A.dmod = function (d) { var p = sp(d.v), s = trova(p[0], p[1]); formDoc(p[0], s, (s.docs || []).filter(function (x) { return x.id === p[2]; })[0]); };
  A.ddel = function (d) {
    var p = sp(d.v), s = trova(p[0], p[1]), x = (s.docs || []).filter(function (z) { return z.id === p[2]; })[0];
    C().confermaElimina('Eliminare il documento «' + (x.tipo || 'Documento') + '» e il suo file?', function () {
      if (x.file) fdel(x.id); s.docs = s.docs.filter(function (z) { return z.id !== x.id; }); C().save(); C().toast('Eliminato'); scheda(p[0], s.id);
    });
  };
  A.dfile = function (d) {
    var p = sp(d.v), s = trova(p[0], p[1]), x = (s.docs || []).filter(function (z) { return z.id === p[2]; })[0];
    fgetOn(x.id).then(function (b) {
      if (!b) { C().toast('Il file non è ancora su questo dispositivo: aspetta la sincronizzazione'); return; }
      var u = URL.createObjectURL(b); var w = window.open(u, '_blank'); if (!w) { var a = document.createElement('a'); a.href = u; a.download = x.file.name || 'documento'; a.click(); }
      setTimeout(function () { URL.revokeObjectURL(u); }, 60000);
    }, function () { C().toast('Non riesco ad aprire il file'); });
  };
  A.esfiltro = function (d) { F = d.v; vistaScadenze(); };
  function salutoOra() { var h = new Date().getHours(); return h >= 5 && h < 13 ? 'Buongiorno' : h >= 13 && h < 18 ? 'Buon pomeriggio' : 'Buonasera'; }
  function soloIo() { return true; }
  function mittente() { var m = ''; try { m = localStorage.getItem('piattaforma_mittente') || ''; } catch (e) { } return m || 'crocioniedilizia@gmail.com'; }
  function testoMail(s, sel) {
    var rep = ''; try { rep = localStorage.getItem('piattaforma_email') || ''; } catch (e) { }
    return salutoOra() + (s.comm_nome ? ' ' + s.comm_nome : '') + ',\n\nper la gestione del cantiere ci servono i seguenti documenti aggiornati relativi a ' + s.nome + (s.piva ? ' (P.IVA ' + s.piva + ')' : '') + ':\n\n' + sel.map(function (r) { return '- ' + r.t + ': ' + r.m; }).join('\n') + '\n\nPuò inviarli rispondendo a questa e-mail, allegando i file in PDF' + (rep ? ' oppure scrivendo a ' + rep : '') + '.\n\nGrazie e cordiali saluti\nEdilizia Crocioni snc';
  }
  A.esmail = function (d) {
    var p = sp(d.v), t = p[0], s = trova(p[0], p[1]), rich = richiesti(t, s), toccato = false;
    C().openModal('<h2>E-mail al commercialista</h2><p class="muted small" style="margin:-8px 0 10px">' + esc(s.nome) + '</p><form id="frm" novalidate>' +
      '<label>Nome del commercialista<input name="cn" value="' + esc(s.comm_nome || '') + '" autocomplete="off"></label>' +
      '<label>E-mail del commercialista (resta salvata)<input name="ce" type="email" inputmode="email" value="' + esc(s.comm_email || '') + '" placeholder="nome@studio.it" autocomplete="off"></label>' +
      '<div class="checks" style="max-height:none;margin-bottom:10px">' + (rich.length ? rich.map(function (r, i) { return '<label><input type="checkbox" name="r" value="' + i + '" checked>' + esc(r.t) + ' – <b style="' + (r.m === 'documento mancante' ? 'color:#ff5c5c' : 'font-weight:400') + '">' + esc(r.m) + '</b></label>'; }).join('') : '<p class="muted small">Nessun documento da richiedere.</p>') + '</div>' +
      '<label>Invia da (account Gmail, resta salvato)<input name="da" type="email" value="' + esc(mittente()) + '" autocomplete="off"></label><label>Oggetto<input name="og" value="' + esc('Richiesta documenti – ' + s.nome) + '"></label><label>Testo<textarea name="tx" rows="11"></textarea></label>' +
      '<div class="foot" style="flex-wrap:wrap"><button type="button" class="btn sec2" data-act="chiudi">Chiudi</button><button type="button" class="btn sec2" data-act="esmcopia">Copia testo</button><button type="button" class="btn sec2" data-act="esmposta">Programma di posta</button><button type="button" class="btn" data-act="esmgmail">Apri Gmail</button></div>' + (soloIo() ? '<div style="margin-top:12px;padding-top:10px;border-top:1px solid #2a3866"><label>WhatsApp del commercialista (resta salvato)<input name="wa" inputmode="tel" value="' + esc(s.comm_tel || s.telefono || '') + '" placeholder="333 1234567" autocomplete="off"></label><div class="foot" style="margin-top:8px"><button type="button" class="btn" style="background:#25d366;border-color:#25d366;color:#04230f;font-weight:700" data-act="esmwa">Collegamento WhatsApp</button></div><p class="muted small" style="margin:6px 0 0">Si apre WhatsApp con il messaggio già scritto. I file li allego io dalla graffetta.</p></div>' : '') + '</form>');
    var f = $('#frm');
    function sel() { return Array.prototype.filter.call(f.querySelectorAll('input[name=r]'), function (c) { return c.checked; }).map(function (c) { return rich[+c.value]; }); }
    function ricostruisci() { if (!toccato) f.elements.tx.value = testoMail({ nome: s.nome, piva: s.piva, comm_nome: f.elements.cn.value.trim() }, sel()); }
    f.addEventListener('input', function (ev) {
      if (ev.target.name === 'tx') { toccato = true; return; }
      if (ev.target.name === 'cn') { s.comm_nome = f.elements.cn.value.trim(); C().save(); }
      if (ev.target.name === 'wa') { s.comm_tel = f.elements.wa.value.trim(); C().save(); return; }
      if (ev.target.name === 'da') { try { localStorage.setItem('piattaforma_mittente', f.elements.da.value.trim()); } catch (e) { } return; }
      if (ev.target.name === 'ce') { s.comm_email = f.elements.ce.value.trim(); C().save(); }
      ricostruisci();
    });
    f.addEventListener('change', function (ev) { if (ev.target.name === 'r') ricostruisci(); });
    ricostruisci(); ui.mail = { f: f, s: s, sel: sel };
  };
  function datiMail() { var f = ui.mail && ui.mail.f; if (!f || !document.body.contains(f)) return null; var e = f.elements.ce.value.trim(); return { to: e, da: f.elements.da.value.trim(), su: f.elements.og.value, tx: f.elements.tx.value }; }
  function segna(via) { var u = ui.mail; if (!u || !u.s) return; u.s.ult_mail = { t: new Date().toISOString(), via: via, docs: u.sel().map(function (r) { return r.t; }) }; C().save(); aggiornaAlert(); C().closeModal(); C().toast('Segnato: mail inviata oggi'); if (V) renderScheda(); }
  function isoGiorno(n) { var d = new Date(); d.setDate(d.getDate() - n); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  A.esmsegna = function (d) {
    C().openModal('<h2>Mail già inviata</h2><p class="muted">Quando l\'hai inviata?</p><div style="display:flex;gap:8px;margin-bottom:10px"><button type="button" class="btn sm sec2" data-act="esmgiorno" data-v="0">Oggi</button><button type="button" class="btn sm sec2" data-act="esmgiorno" data-v="1">Ieri</button><button type="button" class="btn sm sec2" data-act="esmgiorno" data-v="2">2 giorni fa</button></div><label>Oppure scegli la data<input type="date" id="esd" value="' + isoGiorno(0) + '" max="' + isoGiorno(0) + '"></label><div class="foot"><button type="button" class="btn sec2" data-act="chiudi">Annulla</button><button type="button" class="btn" data-act="esmsegnaok" data-v="' + d.v + '">Segna</button></div>');
  };
  A.esmgiorno = function (d) { var i = document.getElementById('esd'); if (i) i.value = isoGiorno(+d.v); };
  A.esmsegnaok = function (d) {
    var i = document.getElementById('esd'), v = i && i.value; if (!/^\d{4}-\d{2}-\d{2}$/.test(v || '')) { C().toast('Scegli la data'); return; }
    var p = sp(d.v), s = trova(p[0], p[1]); s.ult_mail = { t: new Date(v + 'T12:00:00').toISOString(), via: 'segnata a mano', docs: [] };
    C().save(); aggiornaAlert(); C().closeModal(); C().toast('Segnato: mail inviata ' + faTxt(s.ult_mail.t)); renderScheda();
  };
  A.esmtogli = function (d) { var p = sp(d.v), s = trova(p[0], p[1]); delete s.ult_mail; C().save(); aggiornaAlert(); C().toast('Segno tolto'); renderScheda(); };
  A.esmwa = function () {
    var m = datiMail(); if (!m) return; var f = ui.mail.f, n = String(f.elements.wa ? f.elements.wa.value : '').replace(/\D+/g, '');
    if (n.indexOf('00') === 0) n = n.slice(2); if (n.length === 10 && n.charAt(0) === '3') n = '39' + n;
    if (n.length < 9) { C().toast('Scrivi il numero WhatsApp'); return; }
    var url = 'https://wa.me/' + n + '?text=' + encodeURIComponent(m.tx); segna('WhatsApp'); var w = window.open(url, '_blank'); if (!w) location.href = url;
  };
  A.esmcopia = function () { var m = datiMail(); if (!m) return; var ok = function () { C().toast('Testo copiato'); }; if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(m.tx).then(ok, function () { ui.mail.f.elements.tx.select(); }); else ui.mail.f.elements.tx.select(); };
  A.esmgmail = function () { var m = datiMail(); if (!m) return; if (!m.to) { C().toast('Scrivi prima l\'e-mail del commercialista'); return; }
    var comp = 'https://mail.google.com/mail/?view=cm&fs=1&to=' + encodeURIComponent(m.to) + '&su=' + encodeURIComponent(m.su) + '&body=' + encodeURIComponent(m.tx);
    var url = m.da ? 'https://accounts.google.com/AccountChooser?Email=' + encodeURIComponent(m.da) + '&continue=' + encodeURIComponent(comp) : comp;
    segna('Gmail'); var w = window.open(url, '_blank'); if (!w) location.href = url; };
  A.esmposta = function () { var m = datiMail(); if (!m) return; if (!m.to) { C().toast('Scrivi prima l\'e-mail del commercialista'); return; } segna('posta'); location.href = 'mailto:' + m.to + '?subject=' + encodeURIComponent(m.su) + '&body=' + encodeURIComponent(m.tx); };
}
/* trascinare i file ovunque: sulla riga di un lavoratore/ditta, sulla sua scheda, sul modulo del documento */
function hasF(e) { var t = e.dataTransfer && e.dataTransfer.types; return t && Array.prototype.indexOf.call(t, 'Files') >= 0; }
function inFormDoc() { var f = $('#frm'); return f && f.elements && f.elements.file && f.elements.tipo && f.elements.cartella && !$('#modal').hidden; }
function bersaglio(e) {
  if (inFormDoc()) return { k: 'form' };
  if ($('#modal:not([hidden]) .sheet')) return null;
  var tl = e.target && e.target.closest ? e.target.closest('[data-act="ecart"][data-id]') : null;
  if (tl && V && tl.getAttribute('data-id')) return { k: 'cartella', v: tl.getAttribute('data-v'), cart: tl.getAttribute('data-id'), el: tl };
  if (V) return { k: 'sched', v: V.t + ':' + V.id, cart: V.cart };
  var r = e.target && e.target.closest ? e.target.closest('[data-act="esapri"]') : null; if (r) return { k: 'riga', v: r.getAttribute('data-v'), el: r };
  return { k: 'pagina' };
}
function evid(x, on) { var el = x && x.el; if (el) el.classList.toggle('dropsheet', !!on); }
var ultEv = null;
window.addEventListener('dragover', function (e) {
  if (!hasF(e)) return; var tg = bersaglio(e); if (!tg || $('#modal #fin')) return; e.preventDefault();
  if (ultEv && ultEv.el !== tg.el) evid(ultEv, false); ultEv = tg; evid(tg, tg.k !== 'pagina');
});
window.addEventListener('drop', function (e) {
  if (!hasF(e)) return; if ($('#modal #fin')) return; var tg = bersaglio(e); if (ultEv) evid(ultEv, false); ultEv = null; if (!tg) return;
  e.preventDefault(); var fl = e.dataTransfer.files; if (!fl || !fl.length) return;
  var mettiFile = function () { try { var dt = new DataTransfer(); dt.items.add(fl[0]); $('#frm').elements.file.files = dt.files; $('#frm').elements.file.dispatchEvent(new Event('change')); C().toast('File pronto: ' + fl[0].name); if (!$('#frm').elements.tipo.value) $('#frm').elements.tipo.focus(); } catch (x) { C().toast('Non riesco a leggere il file trascinato'); } };
  if (tg.k === 'form') { mettiFile(); return; }
  if (tg.k === 'pagina') { C().toast('Rilascia il file sul nome del lavoratore o della ditta'); return; }
  var p = tg.v.split(':'), s = trova(p[0], p[1]); if (!s) return;
  ui.ultCart = tg.k === 'riga' ? '' : (tg.cart || ''); formDoc(p[0], s, null); mettiFile();
});
function daLink() {
  var m = /#mail=(aut|dit):(.+)$/.exec(decodeURIComponent(location.hash || '')); if (!m) return;
  var s = trova(m[1], m[2]); try { history.replaceState(null, '', location.pathname + location.search); } catch (x) { }
  if (!s) return; scheda(m[1], s.id, ''); C().ACT.esmail({ v: m[1] + ':' + s.id });
}
window.Esterni = { render: render, reg: reg, aggiorna: aggiornaAlert, daLink: daLink };
})();
