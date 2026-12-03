/* Archivio Ditta – documenti, attestati e scadenze (v1)
   I file restano sul dispositivo (IndexedDB), i dati nel browser. Backup completo in ZIP.
   Lettura automatica dei documenti: opzionale, con la tua chiave API Anthropic. */
(function () {
'use strict';

var KEY = 'archivio_ditta_v1', AKEY = 'archivio_ditta_apikey';
var MODEL_DEFAULT = 'claude-sonnet-5-5';

/* ---------------------------------------------------------------- categorie e tipi */
var CATS_BASE = [
  ['Corsi e attestati sicurezza', 'Corsi'],
  ['Certificazioni e qualificazioni (SOA, ISO)', 'SOA e ISO'],
  ['White list e regolarità (DURC, antimafia)', 'White list e DURC'],
  ['Assicurazioni e polizze', 'Assicurazioni'],
  ['Visure e iscrizioni', 'Visure'],
  ['Idoneità sanitarie', 'Idoneità'],
  ['Mezzi e attrezzature', 'Mezzi'],
  ['Documenti personali soci', 'Soci'],
  ['Scadenze manuali', 'Manuali'],
  ['Altro', 'Altro']
];
var CATS = CATS_BASE.slice();
function rebuildCats(extra, hidden) { CATS = CATS_BASE.filter(function (c) { return (hidden || []).indexOf(c[0]) < 0; }).concat((extra || []).map(function (n) { return [n, n]; })); }
function catTipo(t) { var n = CATS_BASE[t[0]][0]; return CATS.some(function (c) { return c[0] === n; }) ? n : 'Altro'; }
var CAT_SOCI = 'Documenti personali soci';
var ATT = window.MODO === 'att', CAT_ATT = 'Corsi e attestati sicurezza';
function isSocio(d) { return d.categoria === CAT_SOCI || /identit|patente|tessera sanitaria|passaporto|documento personale/i.test(d.tipo || ''); }
var TIPI = [ // [categoria, tipo, mesi di validità predefinita (0 = nessuna scadenza fissa)]
  [0, 'Formazione generale lavoratori', 0], [0, 'Formazione specifica lavoratori', 60], [0, 'Aggiornamento formazione lavoratori', 60],
  [0, 'Formazione preposto', 24], [0, 'Formazione dirigente', 60], [0, 'Formazione RLS', 12], [0, 'Formazione datore di lavoro / RSPP', 60],
  [0, 'Addetto antincendio', 60], [0, 'Addetto primo soccorso', 36], [0, 'Lavori in quota e DPI anticaduta', 48],
  [0, 'Montaggio e smontaggio ponteggi', 48], [0, 'Abilitazione gru, PLE, macchine movimento terra', 60],
  [1, 'Attestazione SOA', 60], [1, 'Certificazione ISO 9001', 36], [1, 'Certificazione ISO 14001', 36], [1, 'Certificazione ISO 45001', 36], [1, 'Rating di legalità', 24],
  [2, 'Iscrizione White List Prefettura', 12], [2, 'DURC', 4], [2, 'Comunicazione antimafia', 6],
  [3, 'Polizza RCT/RCO', 12], [3, 'Polizza CAR', 0], [3, 'Fideiussione', 0],
  [4, 'Visura camerale', 6], [4, 'Iscrizione Albo gestori ambientali', 60], [4, 'Iscrizione Cassa Edile', 0],
  [5, 'Giudizio di idoneità alla mansione', 12],
  [5, 'Cartellino badge di cantiere', 0],
  [6, 'Revisione', 24], [6, 'Assicurazione RCA', 12], [6, 'Verifica periodica', 12],
  [7, 'Carta d\'identità', 0], [7, 'Patente di guida', 0], [7, 'Tessera sanitaria / codice fiscale', 0], [7, 'Passaporto', 0], [7, 'Altro documento personale', 0]
];
var CAMPI_DITTA = ['Ragione sociale', 'Sede legale', 'Partita IVA', 'Codice fiscale', 'REA', 'Posizione INPS', 'Posizione INAIL', 'Cassa Edile', 'PEC', 'E-mail', 'Telefono',
  'Legale rappresentante', 'Codice ATECO', 'CCNL applicato', 'Attestazione SOA (categorie e classifiche)', 'Certificazioni ISO', 'Iscrizione White List'];

/* ---------------------------------------------------------------- utilità */
function $(s, r) { return (r || document).querySelector(s); }
function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
function pad(n) { return (n < 10 ? '0' : '') + n; }
function iso(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
function parse(s) { if (!s || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return null; var p = s.split('-'), d = new Date(+p[0], +p[1] - 1, +p[2]); return isNaN(d) ? null : d; }
function today() { var d = new Date(); return new Date(d.getFullYear(), d.getMonth(), d.getDate()); }
function fmt(s) { var d = parse(s); return d ? pad(d.getDate()) + '/' + pad(d.getMonth() + 1) + '/' + d.getFullYear() : '—'; }
function days(s) { var d = parse(s); return d ? Math.round((d - today()) / 86400000) : null; }
function addMonths(s, m) {
  var d = parse(s); if (!d) return '';
  var day = d.getDate(), t = new Date(d.getFullYear(), d.getMonth() + m, 1);
  t.setDate(Math.min(day, new Date(t.getFullYear(), t.getMonth() + 1, 0).getDate())); return iso(t);
}
function monthsFor(tipo) {
  var t = String(tipo || '').trim().toLowerCase();
  for (var i = 0; i < TIPI.length; i++) if (TIPI[i][1].toLowerCase() === t) return TIPI[i][2];
  return 0;
}
function fsize(n) { return n > 1048576 ? (n / 1048576).toFixed(1).replace('.', ',') + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB'; }
var toastT;
function undoToast(m, fn) { var t = $('#toast'); ui.undo = fn; t.innerHTML = esc(m) + ' <button class="btn sm" data-act="annulla" style="margin-left:8px">Annulla</button>'; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(function () { t.hidden = true; ui.undo = null; }, 9000); }
function toast(m) { var t = $('#toast'); t.textContent = m; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(function () { t.hidden = true; }, 2800); }
function copy(txt) {
  var done = function () { toast('Copiato'); };
  if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt).then(done, fallback); else fallback();
  function fallback() { var t = document.createElement('textarea'); t.value = txt; t.style.position = 'fixed'; t.style.opacity = '0'; document.body.appendChild(t); t.select(); try { document.execCommand('copy'); done(); } catch (e) { toast('Copia non riuscita'); } t.remove(); }
}
function loadScript(src) { return new Promise(function (ok, ko) { var s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = function () { ko(new Error('Rete non disponibile')); }; document.head.appendChild(s); }); }
function download(blob, name) { var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1500); }

/* ---------------------------------------------------------------- file (IndexedDB) */
var _db;
function odb() {
  if (_db) return _db;
  _db = new Promise(function (ok, ko) {
    var r = indexedDB.open('archivio_ditta', 2);
    r.onupgradeneeded = function () { var s = r.result.objectStoreNames; if (!s.contains('files')) r.result.createObjectStore('files'); if (!s.contains('meta')) r.result.createObjectStore('meta'); };
    r.onsuccess = function () { ok(r.result); }; r.onerror = function () { ko(r.error); };
  });
  return _db;
}
function tx(mode, fn) { return odb().then(function (d) { return new Promise(function (ok, ko) { var t = d.transaction('files', mode), st = t.objectStore('files'), req = fn(st); t.oncomplete = function () { ok(req && req.result); }; t.onerror = function () { ko(t.error); }; t.onabort = function () { ko(t.error); }; }); }); }
function fput(id, blob) { return tx('readwrite', function (s) { return s.put(blob, id); }); }
function fgetOn(id) { return (window.HubSync && HubSync.prendi) ? HubSync.prendi(id) : fget(id); }
function fget(id) { return tx('readonly', function (s) { return s.get(id); }); }
function mtx(mode, fn) { return odb().then(function (d) { return new Promise(function (ok, ko) { var t = d.transaction('meta', mode), req = fn(t.objectStore('meta')); t.oncomplete = function () { ok(req && req.result); }; t.onerror = function () { ko(t.error); }; t.onabort = function () { ko(t.error); }; }); }); }
function fdel(id) { return tx('readwrite', function (s) { return s.delete(id); }); }

/* ---------------------------------------------------------------- dati */
var db, ui = { chiuse: {}, tab: 'doc', cat: 'tutte', stato: null, q: '', int: '' }, queue = [], qn = 0, qtot = 0;
function empty() { return { v: 2, docs: [], ditta: [], legali: null, iban: [], cats: [], nascoste: [], sub: [], settings: { avviso: 60, model: MODEL_DEFAULT, lastBackup: 0 } }; }
function normalize(d) {
  var e = empty(); d = d || {};
  e.docs = Array.isArray(d.docs) ? d.docs : []; e.ditta = Array.isArray(d.ditta) ? d.ditta : [];
  var s = d.settings || {};
  e.settings = { avviso: +s.avviso > 0 ? +s.avviso : 60, model: s.model || MODEL_DEFAULT, lastBackup: +s.lastBackup || 0 };
  var lg = d.legali || {}; e.legali = { sel: lg.sel || '', persone: Array.isArray(lg.persone) && lg.persone.length ? lg.persone : [{ id: 'leg-alberto', nome: 'Crocioni Alberto', nascita: '', cf: '', residenza: '' }, { id: 'leg-stefano', nome: 'Crocioni Stefano', nascita: '', cf: '', residenza: '' }, { id: 'leg-giuliano', nome: 'Crocioni Giuliano', nascita: '', cf: '', residenza: '' }] };
  if (e.legali.persone.length === 2 && e.legali.persone.every(function (x) { return x.id === 'leg-alberto' || x.id === 'leg-stefano'; })) e.legali.persone.push({ id: 'leg-giuliano', nome: 'Crocioni Giuliano', nascita: '', cf: '', residenza: '' });
  if (!e.legali.persone.some(function (x) { return x.id === e.legali.sel; })) e.legali.sel = e.legali.persone[0].id;
  e.cats = (Array.isArray(d.cats) ? d.cats : []).filter(function (n, i, arr) { return n && typeof n === 'string' && arr.indexOf(n) === i && !CATS_BASE.some(function (c) { return c[0] === n; }); });
  e.nascoste = (Array.isArray(d.nascoste) ? d.nascoste : []).filter(function (n) { return n !== 'Altro' && n !== CAT_SOCI && CATS_BASE.some(function (c) { return c[0] === n; }); });
  rebuildCats(e.cats, e.nascoste);
  e.sub = (Array.isArray(d.sub) ? d.sub : []).filter(function (x) { return x && x.id && x.nome && x.cat; });
  e.sub.forEach(function (x) { x.parent = x.parent || ''; if (x.parent && !e.sub.some(function (y) { return y.id === x.parent && y.cat === x.cat && y.id !== x.id; })) x.parent = ''; });
  e.docs.forEach(function (x) { if (x.sotto && !e.sub.some(function (z) { return z.id === x.sotto && z.cat === x.categoria; })) delete x.sotto; });
  e.iban = Array.isArray(d.iban) ? d.iban : [];
  while (e.iban.length < 4) e.iban.push({ id: uid(), banca: '', iban: '' });
  e.iban.forEach(function (x) { x.id = x.id || uid(); });
  e.docs.forEach(function (x) { x.id = x.id || uid(); });
  e.ditta.forEach(function (x) { x.id = x.id || uid(); });
  return e;
}
function load() { try { db = normalize(JSON.parse(localStorage.getItem(KEY))); } catch (e) { db = empty(); } }
function publish() {
  /* riepilogo scadenze per la home della piattaforma */
  try {
    var items = db.docs.filter(function (d) { var s = stato(d); return s === 'scaduto' || s === 'urgente'; })
      .sort(function (a, b) { return days(a.scadenza) - days(b.scadenza); })
      .map(function (d) { return { t: d.tipo + (d.intestatario ? ' – ' + d.intestatario : ''), s: stato(d), g: giorniTxt(d), d: d.scadenza }; });
    var cn = { scaduto: 0, urgente: 0, valido: 0, senza: 0 };
    db.docs.forEach(function (d) { cn[stato(d)]++; });
    var pross = db.docs.filter(function (d) { return d.scadenza; }).sort(function (a, b) { return days(a.scadenza) - days(b.scadenza); }).slice(0, 8)
      .map(function (d) { return { t: d.tipo + (d.intestatario ? ' – ' + d.intestatario : ''), s: stato(d), g: giorniTxt(d), d: d.scadenza }; });
    var ia = db.docs.filter(function (d) { return d.categoria === CAT_ATT; }), itemsA = ia.filter(function (d) { var s = stato(d); return s === 'scaduto' || s === 'urgente'; })
      .sort(function (a, b) { return days(a.scadenza) - days(b.scadenza); }).map(function (d) { return { t: d.tipo + (d.intestatario ? ' – ' + d.intestatario : ''), s: stato(d), g: giorniTxt(d), d: d.scadenza }; });
    localStorage.setItem('piattaforma_alert_attestati', JSON.stringify({ n: ia.length, items: itemsA, ts: Date.now() }));
    localStorage.setItem('piattaforma_alert_archivio', JSON.stringify({ n: db.docs.length, items: items, pross: pross, cn: cn, ts: Date.now() }));
  } catch (e) { }
}
function save() { try { localStorage.setItem(KEY, JSON.stringify(db)); } catch (e) { toast('Memoria piena: fai un backup'); } publish(); render(); }
function docById(id) { return db.docs.filter(function (d) { return d.id === id; })[0]; }
function stato(d) {
  var g = days(d.scadenza);
  if (g === null) return 'senza';
  if (g < 0) return 'scaduto';
  return g <= db.settings.avviso ? 'urgente' : 'valido';
}
function giorniTxt(d) {
  var g = days(d.scadenza); if (g === null) return 'nessuna scadenza';
  if (g < 0) return 'scaduto da ' + (-g) + (g === -1 ? ' giorno' : ' giorni');
  if (g === 0) return 'scade oggi';
  return 'tra ' + g + (g === 1 ? ' giorno' : ' giorni');
}
function conteggi() { var c = { scaduto: 0, urgente: 0, valido: 0, senza: 0 }; db.docs.filter(function (d) { return !isSocio(d); }).forEach(function (d) { c[stato(d)]++; }); return c; }

/* ---------------------------------------------------------------- viste */
var ICON = {
  doc: '<path d="M14 3H7a2 2 0 00-2 2v14a2 2 0 002 2h10a2 2 0 002-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h6"/>',
  ditta: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8 7V4h8v3M3 13h18"/>',
  altro: '<path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/>'
};
var NAV = [['doc', 'Documenti'], ['ditta', 'Dati ditta'], ['altro', 'Altro']];
var CLIP = '<svg class="clip" viewBox="0 0 24 24" aria-label="con file"><path d="M21 12l-8.5 8.5a5 5 0 01-7-7L14 5a3.5 3.5 0 015 5l-8.5 8.5a2 2 0 01-3-3L15 8"/></svg>';

/* ---- documenti nella cartella Attestati che non sono corsi */
function tipiCorso() { return TIPI.filter(function (t) { return t[0] === 0; }).map(function (t) { return t[1].toLowerCase(); }); }
function nonCorsi() { var tc = tipiCorso(); return db.docs.filter(function (d) { var t = String(d.tipo || '').trim().toLowerCase(); return d.categoria === CAT_ATT && tc.indexOf(t) < 0 && !/corso|formazione|attestat|addett|abilitazion|aggiornament|patentino|preposto|\brls\b|rspp|antincendio|soccorso|ponteggi|quota|dpi|sicurezza|lavoratori/.test(t); }); }
function destNonCorso(d) { var t = TIPI.filter(function (x) { return x[1].toLowerCase() === String(d.tipo || '').trim().toLowerCase(); })[0]; var n = t ? CATS_BASE[t[0]][0] : 'Altro'; return n !== CAT_ATT && CATS.some(function (c) { return c[0] === n; }) ? n : 'Altro'; }
/* ---- sottocartelle annidate */
function figli(cat, parent) { return db.sub.filter(function (z) { return z.cat === cat && (z.parent || '') === (parent || ''); }).sort(function (a, b) { return a.nome.localeCompare(b.nome, 'it'); }); }
function discendenti(id) { var o = [id]; db.sub.forEach(function (z) { if (z.parent === id) o = o.concat(discendenti(z.id)); }); return o; }
function subById(id) { return db.sub.filter(function (z) { return z.id === id; })[0]; }
function sottoPath(id) { var o = [], z = subById(id), n = 0; while (z && n++ < 30) { o.unshift(z.nome); z = z.parent ? subById(z.parent) : null; } return o.join(' / '); }
function contaRic(id) { var ids = discendenti(id); return db.docs.filter(function (d) { return ids.indexOf(d.sotto) >= 0; }); }
function alberoOpz(cat) {
  var o = [{ v: '', t: 'Nessuna (cartella principale)' }];
  (function giu(parent, liv) { figli(cat, parent).forEach(function (z) { o.push({ v: z.id, t: new Array(liv + 1).join('— ') + z.nome }); giu(z.id, liv + 1); }); })('', 1);
  return o;
}
/* destinazioni per lo spostamento: categorie e sottocartelle, escluse quelle indicate */
function destinazioni(escl) {
  var o = [];
  CATS.forEach(function (c) {
    if (c[0] === CAT_SOCI) return;
    o.push({ cat: c[0], sub: '', liv: 0, t: c[0] });
    (function giu(parent, liv) { figli(c[0], parent).forEach(function (z) { if (escl && escl.indexOf(z.id) >= 0) return; o.push({ cat: c[0], sub: z.id, liv: liv, t: z.nome }); giu(z.id, liv + 1); }); })('', 1);
  });
  return o;
}
function dialogoSposta(titolo, escl, onOk) {
  var L = destinazioni(escl);
  openModal('<h2>' + esc(titolo) + '</h2><form id="frm" novalidate><div class="checks" style="max-height:52vh;margin-bottom:12px">' + L.map(function (x, i) {
    return '<label style="padding-left:' + (x.liv * 18 + 8) + 'px"><input type="radio" name="dest" value="' + i + '"> ' + (x.liv ? '' : '<b>') + esc(x.t) + (x.liv ? '' : '</b>') + '</label>';
  }).join('') + '</div><div class="foot"><button type="button" class="btn sec2" data-act="chiudi">Annulla</button><button class="btn" type="submit">Sposta qui</button></div></form>');
  $('#frm').addEventListener('submit', function (ev) {
    ev.preventDefault(); var r = document.querySelector('#frm input[name="dest"]:checked'); if (!r) { toast('Scegli dove spostare'); return; }
    closeModal(); onOk(L[+r.value]);
  });
}
function viewDoc() {
  var c = conteggi(), n = db.docs.filter(function (d) { return !isSocio(d); }).length;
  var h = '<div class="dhead" style="align-items:center"><h1 style="flex:1">Documenti</h1><button class="btn sec2 sm" data-act="nuovo">Senza file</button><button class="btn" data-act="carica">+ Carica file</button></div><div class="dropz" data-act="carica"><b>Trascina qui i file</b><span>PDF o foto, anche più di uno. Oppure tocca per sceglierli.</span></div>';
  if (ui.int) h += '<div class="banner org"><div class="bt">Stai caricando attestati per ' + esc(ui.int) + '<small>Il nome viene inserito da solo in ogni documento nuovo.</small></div><div class="ba"><button class="btn sm sec2" data-act="noint">Smetti</button></div></div>';
  if (!n) {
    h += '<div class="empty"><h3>Qui metti tutti i documenti della ditta</h3><p>Attestati dei corsi, SOA, ISO, White List, DURC, polizze, visure. Carichi i file e l\'archivio legge i dati e le scadenze, poi ti avvisa prima che scadano.</p>' +
      '<button class="btn" data-act="carica">Carica i primi file</button><button class="btn sec2" data-act="nuovo">Aggiungi senza file</button></div>';
  }
  var urg = c.scaduto + c.urgente;
  if (urg) {
    h += '<div class="banner ' + (c.scaduto ? 'red' : 'org') + '"><div class="bt">' + [c.scaduto ? c.scaduto + (c.scaduto === 1 ? ' documento scaduto' : ' documenti scaduti') : '', c.urgente ? c.urgente + ' in scadenza entro ' + db.settings.avviso + ' giorni' : ''].filter(Boolean).join(' · ') +
      '<small>Rinnova prima della data indicata.</small></div><div class="ba"><button class="btn sm" data-act="fstato" data-v="' + (c.scaduto ? 'scaduto' : 'urgente') + '">Mostra</button><button class="btn sm sec2" data-act="ics">Aggiungi al calendario</button></div></div>';
  }
  var giorni = db.settings.lastBackup ? Math.floor((Date.now() - db.settings.lastBackup) / 86400000) : null;
  var autoOk = FSA && AUTO.handle && AUTO.perm === 'granted';
  if (FSA && AUTO.handle && AUTO.perm !== 'granted') h += '<div class="banner org"><div class="bt">Backup automatico in attesa<small>Tocca per dare il permesso alla cartella, poi il salvataggio parte da solo.</small></div><div class="ba"><button class="btn sm" data-act="autorizza">Autorizza</button></div></div>';
  if (!autoOk && !(FSA && AUTO.handle) && db.docs.some(function (d) { return d.file; }) && (giorni === null || giorni > 14)) {
    h += '<div class="banner org"><div class="bt">' + (giorni === null ? 'Non hai ancora fatto un backup' : 'Ultimo backup ' + giorni + ' giorni fa') + '<small>I file sono su questo dispositivo: scarica una copia di sicurezza.</small></div><div class="ba"><button class="btn sm sec2" data-act="backup">Fai il backup</button></div></div>';
  }
  var q = ui.q.toLowerCase(), filtro = !!(q || ui.stato);
  var ord = function (a, b) { var x = days(a.scadenza), y = days(b.scadenza); if (x === null && y === null) return (a.titolo || '').localeCompare(b.titolo || '', 'it'); if (x === null) return 1; if (y === null) return -1; return x - y; };
  var riga = function (d) {
    var st = stato(d), cls = { scaduto: 'st-scaduto', urgente: 'st-urgente', valido: 'st-ok', senza: 'st-nodata' }[st];
    return '<div class="row ' + cls + (ui.sel && ui.sel[d.id] ? ' sel' : '') + '" data-act="' + (ui.sel ? 'tsel' : 'apri') + '" data-id="' + esc(d.id) + '" style="cursor:pointer"><div class="bar"></div>' + (ui.sel ? '<span class="chk">' + (ui.sel[d.id] ? '✔' : '') + '</span>' : '') + '<div class="rmain"><div class="rt">' + esc(d.titolo || d.tipo || 'Documento') + (d.file ? CLIP : '') + '</div>' +
      '<div class="rs">' + esc([d.intestatario, d.tipo !== d.titolo ? d.tipo : ''].filter(Boolean).join(' · ') || '—') + '</div></div>' +
      '<div class="rd"><b>' + (d.scadenza ? fmt(d.scadenza) : '—') + '</b><span>' + giorniTxt(d) + '</span></div></div>';
  };
  var visibili = db.docs.filter(function (d) { return !isSocio(d); });
  var corrisponde = function (d) { if (ui.stato && stato(d) !== ui.stato) return false; return !q || [d.titolo, d.tipo, d.intestatario, d.numero, d.ente, d.note, d.categoria].join(' ').toLowerCase().indexOf(q) >= 0; };
  var cercaBox = '<div class="toolbar"><input id="q" type="search" placeholder="Cerca in tutti i documenti" value="' + esc(ui.q) + '" aria-label="Cerca"></div>';
  /* dentro una categoria */
  var catIdx = ui.catSel ? CATS.map(function (c) { return c[0]; }).indexOf(ui.catSel) : -1;
  if (ui.catSel && catIdx < 0) ui.catSel = null;
  if (ui.catSel && !filtro) {
    var custom = catIdx >= CATS.length - db.cats.length, tuttiCat = visibili.filter(function (d) { return d.categoria === ui.catSel; }).sort(ord);
    var sa = ui.sotto ? subById(ui.sotto) : null; if (ui.sotto && (!sa || sa.cat !== ui.catSel)) { ui.sotto = null; sa = null; }
    var corrente = sa ? sa.id : '', qui = tuttiCat.filter(function (d) { return (d.sotto || '') === corrente; }), kids = figli(ui.catSel, corrente);
    var ic = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7a2 2 0 012-2h4l2 2h8a2 2 0 012 2v8a2 2 0 01-2 2H5a2 2 0 01-2-2z"/></svg>';
    var nsel = ui.sel ? Object.keys(ui.sel).filter(function (k) { return ui.sel[k]; }).length : 0;
    var griglia = kids.length ? '<div class="cgrid" style="margin-bottom:14px">' + kids.map(function (z) {
      var t = contaRic(z.id), sc = t.filter(function (d) { return stato(d) === 'scaduto'; }).length, ur = t.filter(function (d) { return stato(d) === 'urgente'; }).length, nf = figli(ui.catSel, z.id).length;
      return '<button class="ctile' + (sc ? ' rosso' : ur ? ' arancio' : '') + '" data-act="apsub" data-v="' + esc(z.id) + '">' + ic + '<span class="cname">' + esc(z.nome) + '</span><span class="cinfo">' + t.length + (t.length === 1 ? ' documento' : ' documenti') + (nf ? ' · ' + nf + (nf === 1 ? ' cartella' : ' cartelle') : '') + '</span>' + (sc || ur ? '<span class="cbadge ' + (sc ? 'r' : 'o') + '">' + (sc || ur) + '</span>' : '') + '</button>';
    }).join('') + '</div>' : '';
    var azioni = ui.sel
      ? '<div class="banner org" style="margin-bottom:12px"><div class="bt">' + nsel + (nsel === 1 ? ' documento selezionato' : ' documenti selezionati') + '<small>Tocca i documenti per sceglierli.</small></div><div class="ba"><button class="btn sm" data-act="spostasel"' + (nsel ? '' : ' disabled') + '>Sposta</button><button class="btn sm dng" data-act="elimsel"' + (nsel ? '' : ' disabled') + '>Elimina</button><button class="btn sm sec2" data-act="selall">Tutti</button><button class="btn sm sec2" data-act="selmode">Fine</button></div></div>'
      : '<div class="bar-actions"><button class="btn sm" data-act="carica-cat" data-v="' + catIdx + '">+ Carica file</button><button class="btn sm sec2" data-act="nuovo-cat" data-v="' + catIdx + '">+ Senza file</button><button class="btn sm sec2" data-act="nsub">+ Sottocartella</button>' + (qui.length ? '<button class="btn sm sec2" data-act="selmode">Seleziona</button>' : '') + (qui.some(function (d) { return (d.intestatario || '').trim(); }) ? '<button class="btn sm sec2" data-act="orgpers">Una cartella per persona</button>' : '') + '</div>';
    var titoloH = sa ? '<button class="btn sec2 sm" data-act="indietro">← ' + esc(sa.parent ? subById(sa.parent).nome : (ATT ? 'Attestati sicurezza' : ui.catSel)) + '</button><h1 style="flex:1;font-size:22px">' + esc(sa.nome) + '</h1>' : (ATT ? '<h1 style="flex:1;font-size:22px">Attestati sicurezza</h1><button class="btn sm" data-act="stampa-att">Stampa PDF</button>' : '<button class="btn sec2 sm" data-act="indietro">← Categorie</button><h1 style="flex:1;font-size:22px">' + esc(ui.catSel) + '</h1>' + (ui.catSel !== 'Altro' ? '<button class="btn sm" data-act="scadenziario">Scadenziario</button><button class="btn sm" data-act="stampa-att">Stampa PDF</button>' : ''));
    var percorso = sa ? '<p class="muted small" style="margin:-4px 0 10px">' + esc(ui.catSel + ' / ' + sottoPath(sa.id)) + '</p>' : '';
    var fondo = sa
      ? '<div class="bar-actions" style="margin-top:14px"><button class="btn sm sec2" data-act="msub" data-v="' + esc(sa.id) + '">Rinomina</button><button class="btn sm sec2" data-act="spostasub" data-v="' + esc(sa.id) + '">Sposta cartella</button><button class="btn sm dng" data-act="delsub" data-v="' + esc(sa.id) + '">Elimina cartella</button></div>'
      : ATT ? '' : '<div class="bar-actions" style="margin-top:14px">' + (custom ? '<button class="btn sm sec2" data-act="mcat" data-v="' + catIdx + '">Rinomina</button>' : '') + (ui.catSel !== 'Altro' ? '<button class="btn sm dng" data-act="delcat" data-v="' + catIdx + '">Elimina categoria</button>' : (tuttiCat.length ? '<button class="btn sm dng" data-act="svuotaaltro">Elimina tutti i documenti</button>' : '')) + '</div>';
    var fuori = (ATT || ui.catSel === CAT_ATT) && !ui.sel ? nonCorsi() : [];
    var bannerFuori = fuori.length ? '<div class="banner org"><div class="bt">' + fuori.length + (fuori.length === 1 ? ' documento non è un attestato di corso' : ' documenti non sono attestati di corsi') + '<small>Sono finiti in questa cartella ma non c\'entrano: puoi spostarli nelle loro cartelle.</small></div><div class="ba"><button class="btn sm" data-act="attfuori">Controlla</button></div></div>' : '';
    return (ATT ? '' : h) + '<div class="dhead" style="align-items:center">' + titoloH + '</div>' + percorso + bannerFuori + azioni + griglia +
      (kids.length && qui.length ? '<h3 style="margin:4px 0 8px">Documenti</h3>' : '') +
      (qui.length ? '<div class="list">' + qui.map(riga).join('') + '</div>' : (kids.length ? '' : '<div class="empty"><h3>Vuota</h3><p>Carica un file, oppure crea una sottocartella.</p></div>')) + fondo;
  }
  h += '<div class="tiles">' + [['scaduto', 'Scaduti'], ['urgente', 'In scadenza'], ['valido', 'Validi'], ['senza', 'Senza scadenza']].map(function (t) {
    var cls = { scaduto: 't-scaduto', urgente: 't-urgente', valido: 't-prossimo', senza: 't-nodata' }[t[0]];
    return '<button class="tile ' + cls + (ui.stato === t[0] ? ' on' : '') + '" data-act="fstato" data-v="' + t[0] + '"><b>' + c[t[0]] + '</b><span>' + t[1] + '</span></button>';
  }).join('') + '</div>';
  h += cercaBox;
  /* risultati di ricerca o filtro scadenze */
  if (filtro) {
    var l = visibili.filter(corrisponde).sort(ord);
    return h + (ui.stato ? '<div class="bar-actions"><button class="btn sm sec2" data-act="fstato" data-v="' + ui.stato + '">Mostra tutte le categorie</button></div>' : '') +
      (l.length ? '<div class="list">' + l.map(riga).join('') + '</div>' : '<div class="empty"><h3>Nessun risultato</h3><p>Cambia la ricerca.</p></div>');
  }
  /* griglia delle categorie */
  var icona = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7a2 2 0 012-2h4l2 2h8a2 2 0 012 2v8a2 2 0 01-2 2H5a2 2 0 01-2-2z"/></svg>';
  h += '<div class="cgrid">' + CATS.map(function (cat, i) {
    if (cat[0] === CAT_SOCI) return '';
    if (cat[0] === 'Altro' && !visibili.some(function (d) { return d.categoria === 'Altro'; })) return '';
    var t = visibili.filter(function (d) { return d.categoria === cat[0]; }), sc = t.filter(function (d) { return stato(d) === 'scaduto'; }).length, ur = t.filter(function (d) { return stato(d) === 'urgente'; }).length;
    return '<button class="ctile' + (sc ? ' rosso' : ur ? ' arancio' : '') + '" data-act="apricat" data-v="' + i + '">' + icona + '<span class="cname">' + esc(cat[0]) + '</span><span class="cinfo">' + t.length + (t.length === 1 ? ' documento' : ' documenti') + '</span>' +
      (sc || ur ? '<span class="cbadge ' + (sc ? 'r' : 'o') + '">' + (sc || ur) + '</span>' : '') + '</button>';
  }).join('') + '<button class="ctile nuova" data-act="ncat"><span class="plus">+</span><span class="cname">Nuova categoria</span></button></div>';
  if (db.nascoste.length) h += '<div class="bar-actions"><button class="btn sm sec2" data-act="ripristinacat">Ripristina categorie eliminate</button></div>';
  return h;
}

function legale() { return db.legali.persone.filter(function (x) { return x.id === db.legali.sel; })[0] || db.legali.persone[0]; }
function legaleVoci(l) { l = l || legale(); return [['Legale rappresentante', l.nome], ['Data di nascita', l.nascita ? fmt(l.nascita) : ''], ['Codice fiscale', l.cf], ['Residenza', l.residenza]].filter(function (x) { return x[1]; }); }
function boxLegale() {
  var l = legale(), voci = legaleVoci(l);
  var h = '<div class="box"><h3>Legale rappresentante</h3><div class="bar-actions" style="margin-bottom:10px">' + db.legali.persone.map(function (x) { return '<button class="btn sm ' + (x.id === l.id ? '' : 'sec2') + '" data-act="sceglileg" data-id="' + esc(x.id) + '">' + esc(x.nome) + '</button>'; }).join('') + '</div>' +
    '<div class="list">' + [['Nome', l.nome], ['Data di nascita', l.nascita ? fmt(l.nascita) : ''], ['Codice fiscale', l.cf], ['Residenza', l.residenza]].map(function (x) {
      return '<div class="kv"><div data-act="modleg"><div class="k">' + x[0] + '</div><div class="v' + (x[1] ? '' : ' nil') + '">' + (x[1] ? esc(x[1]) : 'Da inserire') + '</div></div>' + (x[1] ? '<button class="btn sm sec2 cp" data-act="copiaval" data-v="' + esc(x[1]) + '">Copia</button>' : '') + '</div>';
    }).join('') + '</div><div class="bar-actions" style="margin-top:10px"><button class="btn sm sec2" data-act="modleg">Modifica dati</button><button class="btn sm sec2" data-act="copialeg">Copia tutti i dati</button></div></div>';
  return h;
}

function ibanFmt(s) { return String(s || '').replace(/\s+/g, '').toUpperCase().replace(/(.{4})/g, '$1 ').trim(); }
function ibanVoci() { return db.iban.filter(function (x) { return x.iban; }).map(function (x, i) { return ['IBAN' + (x.banca ? ' ' + x.banca : ' ' + (i + 1)), ibanFmt(x.iban)]; }); }
function boxIban() {
  return '<div class="box"><div style="display:flex;align-items:center;gap:8px"><h3 style="flex:1;margin:0">IBAN</h3><button class="btn sm sec2" data-act="niban">+ IBAN</button></div><div class="list" style="margin-top:10px">' +
    db.iban.map(function (x, i) {
      return '<div class="kv"><div data-act="modiban" data-id="' + esc(x.id) + '"><div class="k">' + esc(x.banca || 'IBAN ' + (i + 1)) + '</div><div class="v' + (x.iban ? '' : ' nil') + '">' + (x.iban ? esc(ibanFmt(x.iban)) : 'Da inserire') + '</div></div>' + (x.iban ? '<button class="btn sm sec2 cp" data-act="copiaval" data-v="' + esc(ibanFmt(x.iban)) + '">Copia</button>' : '') + '</div>';
    }).join('') + '</div></div>';
}
function viewDitta() {
  var h = '<div class="dhead"><h1 style="flex:1">Dati ditta</h1><button class="btn" data-act="nditta">+ Dato</button></div>' +
    '<div class="bar-actions"><button class="btn sm" data-act="pdfditta">PDF / Invia per e-mail</button><button class="btn sm sec2" data-act="copiatutto">Copia tutto</button><button class="btn sm sec2" data-act="campi">Aggiungi campi mancanti</button></div>' +
    '<p class="muted small" style="margin:-4px 0 14px">Tocca un dato per modificarlo, "Copia" per incollarlo dove ti serve.</p>' + '<div class="duo">' + boxLegale() + boxSoci() + '</div>' + boxIban();
  if (!db.ditta.length) {
    return h + '<div class="empty"><h3>Nessun dato inserito</h3><p>Partita IVA, posizioni INPS e INAIL, SOA, ISO e gli altri dati che ti chiedono di continuo.</p><button class="btn" data-act="campi">Inserisci i campi tipici</button><button class="btn sec2" data-act="importa">Importa dati</button></div>';
  }
  h += '<div class="list">' +
    db.ditta.map(function (x) {
      return '<div class="kv"><div data-act="mditta" data-id="' + esc(x.id) + '"><div class="k">' + esc(x.label) + '</div><div class="v' + (x.value ? '' : ' nil') + '">' + (x.value ? esc(x.value) : 'Da inserire') + '</div></div>' +
        (x.value ? '<button class="btn sm sec2 cp" data-act="copia" data-id="' + esc(x.id) + '">Copia</button>' : '') + '</div>';
    }).join('') + '</div>';
  return h;
}


function boxSoci() {
  var h = '<div class="box"><h3>Documenti personali dei soci</h3><p class="muted small">Carta d\'identità, patente, codice fiscale e altri documenti dei soci. Non compaiono nell\'elenco Documenti, ma le scadenze vengono controllate lo stesso.</p>';
  db.legali.persone.forEach(function (s) {
    var t = String(s.nome).toLowerCase().split(/\s+/).filter(Boolean);
    var l = db.docs.filter(function (d) { var x = String(d.intestatario || '').toLowerCase().split(/\s+/); return isSocio(d) && t.every(function (w) { return x.indexOf(w) >= 0; }); });
    h += '<h3 style="margin:14px 0 8px;font-size:16px">' + esc(s.nome) + '</h3>' + (l.length ? '<div class="list">' + l.map(function (d) {
      var st = stato(d), col = { scaduto: 'red', urgente: 'org', valido: 'grn', senza: '' }[st];
      return '<div class="kv"><div data-act="apri" data-id="' + esc(d.id) + '"><div class="k">' + esc(d.tipo || d.titolo) + (d.numero ? ' · n. ' + esc(d.numero) : '') + '</div><div class="v">' + (d.scadenza ? 'scade il ' + fmt(d.scadenza) : 'nessuna scadenza') + ' <span class="pill ' + col + '">' + (d.scadenza ? giorniTxt(d) : '') + '</span></div></div></div>';
    }).join('') + '</div>' : '<p class="muted small">Nessun documento.</p>') +
      '<div class="bar-actions" style="margin-top:8px"><button class="btn sm" data-act="carica-socio" data-id="' + esc(s.id) + '">+ Carica documento</button></div>';
  });
  var altri = db.docs.filter(function (d) { if (!isSocio(d)) return false; return !db.legali.persone.some(function (s) { var t = String(s.nome).toLowerCase().split(/\s+/).filter(Boolean), x = String(d.intestatario || '').toLowerCase().split(/\s+/); return t.every(function (w) { return x.indexOf(w) >= 0; }); }); });
  if (altri.length) h += '<h3 style="margin:14px 0 8px;font-size:16px">Altri intestatari</h3><div class="list">' + altri.map(function (d) { return '<div class="kv"><div data-act="apri" data-id="' + esc(d.id) + '"><div class="k">' + esc(d.tipo || d.titolo) + '</div><div class="v">' + esc(d.intestatario || 'senza intestatario') + (d.scadenza ? ' · scade il ' + fmt(d.scadenza) : '') + '</div></div></div>'; }).join('') + '</div>';
  return h + '</div>';
}
function passForm(cambia) {
  var campi = (cambia ? [{ k: 'old', label: 'Password attuale', req: true, type: 'password' }] : []).concat([{ k: 'p1', label: 'Nuova password', req: true, type: 'password' }, { k: 'p2', label: 'Ripeti la nuova password', req: true, type: 'password' }]);
  simpleForm(cambia ? 'Cambia password' : 'Imposta password', campi, {}, function (o) {
    if (o.p1 !== o.p2) { toast('Le due password non coincidono'); return; }
    if (o.p1.length < 4) { toast('Almeno 4 caratteri'); return; }
    var fatto = function () { passHash(o.p1).then(function (h) { try { localStorage.setItem('piattaforma_delpass', h); } catch (e) { } render(); toast('Password salvata. Segnatela: non si può recuperare.'); }); };
    if (cambia) passHash(o.old).then(function (h) { if (h !== delPass()) toast('Password attuale errata'); else fatto(); }); else fatto();
  });
}
function viewAltro() {
  var key = localStorage.getItem(AKEY) || '';
  var h = '<h1>Impostazioni</h1>';
  h += '<div class="box"><h3>Avvisi di scadenza</h3><label>Giorni di preavviso<input id="avviso" type="number" min="1" max="365" value="' + db.settings.avviso + '"></label>' +
    '<div class="bar-actions"><button class="btn sm" data-act="salva-avviso">Salva</button><button class="btn sm sec2" data-act="ics">Scarica scadenze per il calendario</button></div>' +
    '<p class="hint">Il file del calendario crea un evento per ogni scadenza, con promemoria ' + db.settings.avviso + ' giorni prima, 7 giorni prima e il giorno stesso alle 8. Aprilo dal telefono o dal PC per aggiungerli.</p></div>';
  h += '<div class="box"><h3>Lettura automatica dei documenti</h3><p class="muted small">Quando carichi un file, l\'archivio può leggerlo e compilare titolo, intestatario, numero, ente e date. Serve la tua chiave API Anthropic: resta nel tuo archivio privato (visibile solo con il tuo account Google) e si sincronizza tra i tuoi dispositivi. Senza chiave compili i dati a mano.</p>' +
    '<label>Chiave API<input id="apikey" type="password" autocomplete="off" placeholder="sk-ant-…" value="' + esc(key) + '"></label>' +
    '<label>Modello<input id="model" value="' + esc(db.settings.model) + '"></label><button class="btn sm" data-act="salva-ai">Salva</button></div>';
  h += '<div class="box"><h3>Password per cancellare</h3><p class="muted small">Con la password impostata, prima di cancellare qualsiasi cosa (documenti, categorie, dati, schede del personale, autonomi e ditte esterne) il programma ti chiede conferma e la password. Vale per tutta la piattaforma e si sincronizza tra i dispositivi.</p>' +
    (delPass() ? '<p class="small">Password attiva.</p><div class="bar-actions"><button class="btn sm sec2" data-act="pass-cambia">Cambia password</button><button class="btn sm dng" data-act="pass-togli">Togli password</button></div>' : '<div class="bar-actions"><button class="btn sm" data-act="pass-imposta">Imposta password</button></div><p class="hint">Senza password ti chiede comunque conferma.</p>') + '</div>';
  var fr = +localStorage.getItem('archivio_auto_freq') || 7, last = +localStorage.getItem('archivio_auto_last') || 0;
  h += '<div class="box"><h3>Backup automatico</h3>' + (!FSA ?
    '<p class="muted small">Da questo dispositivo non si può scegliere una cartella. Qui usa "Scarica il backup". Il salvataggio automatico si attiva dal PC, con Chrome o Edge.</p>' :
    !AUTO.handle ? '<p class="muted small">Il programma salva da solo una copia completa (dati, documenti e schede del personale) in una cartella che scegli tu. Se la cartella sta dentro Google Drive o OneDrive sul PC, la copia finisce anche online.</p><div class="bar-actions"><button class="btn sm" data-act="scegli-cartella">Scegli la cartella</button></div>' :
    '<p class="small">Cartella: <b>' + esc(AUTO.name) + '</b><br><span class="muted">Ultimo salvataggio automatico: ' + (last ? new Date(last).toLocaleString('it-IT') : 'ancora nessuno') + (AUTO.perm !== 'granted' ? ' · permesso da confermare' : '') + '</span></p>' +
    '<label>Quanto spesso<select id="freq"><option value="1"' + (fr === 1 ? ' selected' : '') + '>Ogni giorno</option><option value="7"' + (fr === 7 ? ' selected' : '') + '>Ogni settimana</option><option value="30"' + (fr === 30 ? ' selected' : '') + '>Ogni mese</option></select></label>' +
    '<div class="bar-actions">' + (AUTO.perm !== 'granted' ? '<button class="btn sm" data-act="autorizza">Autorizza</button>' : '<button class="btn sm" data-act="auto-ora">Salva ora</button>') + '<button class="btn sm sec2" data-act="scegli-cartella">Cambia cartella</button><button class="btn sm dng" data-act="auto-off">Disattiva</button></div>' +
    '<p class="hint">Si conservano le ultime 8 copie. Quando apri il sito, Chrome può chiederti di confermare l\'accesso alla cartella con un tocco.</p>') + '</div>';
  h += '<div class="box"><h3>Backup e ripristino</h3><p class="muted small">Il backup è un file ZIP con tutti i dati e i documenti. Serve anche per passare l\'archivio a un altro dispositivo.</p>' +
    '<div class="bar-actions"><button class="btn sm" data-act="backup">Scarica il backup</button><button class="btn sm sec2" data-act="importa">Ripristina da file</button></div>' +
    '<p class="hint">' + (db.settings.lastBackup ? 'Ultimo backup: ' + new Date(db.settings.lastBackup).toLocaleDateString('it-IT') : 'Nessun backup fatto finora') + '</p></div>';
  h += '<div class="box"><h3>Prossimi passi</h3><ul class="road"><li><b>POS</b>: da rimettere in un programma dedicato</li><li><b>Cantieri</b>: documenti richiesti per ogni cantiere</li><li><b>Fatture</b> smistate a cantiere o magazzino</li></ul></div>';
  h += '<div class="box"><h3>Dati</h3><p class="muted small">' + db.docs.length + ' documenti · ' + db.ditta.length + ' dati ditta</p><button class="btn dng sm" data-act="reset">Cancella tutto</button></div>';
  return h;
}

function render() {
  if (ATT) { ui.tab = 'doc'; ui.catSel = CAT_ATT; ui.q = ''; ui.stato = null; $('#nav').hidden = true; }
  var c = conteggi(), b = c.scaduto + c.urgente;
  $('#nav').innerHTML = NAV.map(function (n) {
    return '<button data-act="goto" data-v="' + n[0] + '" class="' + (ui.tab === n[0] ? 'on' : '') + '"' + (ui.tab === n[0] ? ' aria-current="page"' : '') + '><svg viewBox="0 0 24 24" aria-hidden="true">' + ICON[n[0]] + '</svg>' + n[1] + (n[0] === 'doc' && b ? '<span class="badge">' + b + '</span>' : '') + '</button>';
  }).join('');
  $('#main').innerHTML = ui.tab === 'doc' ? viewDoc() : ui.tab === 'ditta' ? viewDitta() : viewAltro();
}

/* ---------------------------------------------------------------- modali */
function closeModal() { var m = $('#modal'); m.hidden = true; m.innerHTML = ''; }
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
function confirmBox(msg, onYes, label) { confermaElimina(msg, onYes, label || 'Conferma'); }
function simpleForm(title, fields, vals, onSave, extra) {
  openModal('<h2>' + esc(title) + '</h2><form id="frm" novalidate>' + fields.map(function (f) {
    return '<label>' + f.label + (f.area ? '<textarea name="' + f.k + '">' + esc(vals[f.k] || '') + '</textarea>' : '<input name="' + f.k + '"' + (f.type ? ' type="' + f.type + '"' : '') + ' value="' + esc(vals[f.k] || '') + '"' + (f.req ? ' required' : '') + '>') + '</label>';
  }).join('') + '<div class="foot">' + (extra || '') + '<button type="button" class="btn sec2" data-act="chiudi">Annulla</button><button class="btn" type="submit">Salva</button></div></form>');
  $('#frm').addEventListener('submit', function (ev) {
    ev.preventDefault(); var o = {}, ok = true;
    fields.forEach(function (f) { var el = $('#frm').elements[f.k]; o[f.k] = el.value.trim(); if (f.req && !o[f.k]) { ok = false; el.style.borderColor = 'var(--red)'; } });
    if (!ok) { toast('Compila il campo obbligatorio'); return; }
    onSave(o); closeModal();
  });
}

/* ---------------------------------------------------------------- lettura AI */
function buildPrompt() { return 'Leggi questo documento di un\'impresa edile italiana (attestato di corso, certificazione, polizza, visura, DURC, SOA, ISO, ecc.). ' +
  'Rispondi SOLO con un oggetto JSON con queste chiavi: ' +
  '"categoria" (una tra: ' + CATS.map(function (c) { return '"' + c[0] + '"'; }).join(', ') + '), ' +
  '"tipo" (se coincide con uno di questi usa il testo esatto: ' + TIPI.map(function (t) { return t[1]; }).join('; ') + '; altrimenti una breve descrizione), ' +
  '"intestatario" (persona o ditta a cui è intestato), "numero" (numero del documento, attestato o polizza), "ente" (ente che lo ha emesso), ' +
  '"data_emissione" (AAAA-MM-GG), "data_scadenza" (AAAA-MM-GG, SOLO se scritta nel documento), ' +
  '"note" (max 120 caratteri: dati utili, per esempio categorie e classifiche SOA, ore del corso, ambito della certificazione ISO). ' +
  'Non inventare nulla: se un dato non c\'è, usa una stringa vuota.'; }
function b64(file) { return new Promise(function (ok, ko) { var r = new FileReader(); r.onload = function () { ok(String(r.result).split(',')[1]); }; r.onerror = function () { ko(new Error('File non leggibile')); }; r.readAsDataURL(file); }); }
function leggiAI(file) {
  var key = localStorage.getItem(AKEY);
  if (!key) return Promise.reject(new Error('nokey'));
  var pdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name), mt = pdf ? 'application/pdf' : file.type;
  if (!pdf && !/^image\/(jpeg|png|gif|webp)$/.test(mt)) return Promise.reject(new Error('Formato non leggibile in automatico: compila a mano'));
  if (file.size > 10 * 1048576) return Promise.reject(new Error('File oltre 10 MB: compila a mano'));
  return b64(file).then(function (data) {
    var blk = { type: pdf ? 'document' : 'image', source: { type: 'base64', media_type: mt, data: data } };
    return fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' },
      body: JSON.stringify({ model: db.settings.model || MODEL_DEFAULT, max_tokens: 800, messages: [{ role: 'user', content: [blk, { type: 'text', text: buildPrompt() }] }] })
    });
  }).then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error((j.error && j.error.message) || 'Errore ' + r.status); return j; }); })
    .then(function (j) {
      var t = (j.content || []).map(function (c) { return c.text || ''; }).join(''), m = t.match(/\{[\s\S]*\}/);
      if (!m) throw new Error('Risposta non leggibile'); return JSON.parse(m[0]);
    });
}

/* ---------------------------------------------------------------- scheda documento */
function intestatari() { var s = {}; db.docs.forEach(function (d) { if (d.intestatario) s[d.intestatario] = 1; }); return Object.keys(s).sort(); }
function docForm(doc, file, info) {
  var v = doc || { categoria: ui.soc ? CAT_SOCI : (ui.catPre || 'Altro'), tipo: ui.tipoPre || '', titolo: '', intestatario: ui.int || '', numero: '', ente: '', emissione: '', scadenza: '', note: '', calcolata: false };
  ui.tipoPre = '';
  var cur = { file: file || null, keep: doc && doc.file ? doc.file : null };
  ui.formCur = cur;
  var title = doc ? 'Modifica documento' : (info ? 'Documento ' + info.n + ' di ' + info.tot : 'Nuovo documento');
  var html = '<h2>' + esc(title) + '</h2><form id="frm" novalidate>';
  html += '<div class="filebox" id="filebox">' + fileLine(cur) + '</div><div class="aistat" id="aistat" hidden></div>';
  html += '<label>Categoria<select name="categoria">' + CATS.map(function (c) { return '<option' + (c[0] === v.categoria ? ' selected' : '') + '>' + esc(c[0]) + '</option>'; }).join('') + '</select></label>';
  html += '<label id="subl" hidden>Sottocartella<select name="sotto"></select></label>';
  html += '<label>Tipo di documento<input name="tipo" list="dl-tipi" value="' + esc(v.tipo) + '" placeholder="Scegli o scrivi"></label><datalist id="dl-tipi"></datalist>';
  html += '<label>Titolo<input name="titolo" value="' + esc(v.titolo) + '" placeholder="Se vuoto uso il tipo e l\'intestatario"></label>';
  html += '<label>Intestatario (persona o ditta)<input name="intestatario" list="dl-int" value="' + esc(v.intestatario) + '"></label><datalist id="dl-int">' + intestatari().map(function (x) { return '<option value="' + esc(x) + '">'; }).join('') + '</datalist>';
  html += '<div class="fgrid"><label>Numero<input name="numero" value="' + esc(v.numero) + '"></label><label>Rilasciato da<input name="ente" value="' + esc(v.ente) + '"></label></div>';
  html += '<div class="fgrid"><label>Data emissione<input type="date" name="emissione" value="' + esc(v.emissione) + '"></label><label>Scadenza <span class="calc" id="calc" ' + (v.calcolata ? '' : 'hidden') + '>calcolata, verifica</span><input type="date" name="scadenza" value="' + esc(v.scadenza) + '"></label></div>';
  html += '<label>Note<textarea name="note">' + esc(v.note) + '</textarea></label>';
  html += '<div class="foot">' + (info ? '<button type="button" class="btn sec2" data-act="salta">Salta</button>' : '<button type="button" class="btn sec2" data-act="chiudi">Annulla</button>') +
    '<button class="btn" type="submit">' + (info && info.n < info.tot ? 'Salva e prossimo' : 'Salva') + '</button></div></form>';
  openModal(html);
  var f = $('#frm'), manual = !!(doc && doc.scadenza && !doc.calcolata), calcolata = !!v.calcolata;
  function fill() {
    var ci = CATS_BASE.map(function (c) { return c[0]; }).indexOf(f.elements.categoria.value);
    var sl = db.sub.filter(function (z) { return z.cat === f.elements.categoria.value; }), sv = f.elements.sotto.value || (doc ? doc.sotto : (ui.catSel === f.elements.categoria.value ? ui.sotto : '')) || '';
    f.elements.sotto.innerHTML = alberoOpz(f.elements.categoria.value).map(function (z) { return '<option value="' + esc(z.v) + '"' + (z.v === sv ? ' selected' : '') + '>' + esc(z.t) + '</option>'; }).join('');
    $('#subl').hidden = !sl.length;
    $('#dl-tipi').innerHTML = TIPI.filter(function (t) { return t[0] === ci; }).map(function (t) { return '<option value="' + esc(t[1]) + '">'; }).join('');
  }
  function auto() {
    var m = monthsFor(f.elements.tipo.value), em = f.elements.emissione.value;
    if (m && em && !manual) { f.elements.scadenza.value = addMonths(em, m); calcolata = true; $('#calc').hidden = false; }
  }
  fill();
  f.elements.categoria.addEventListener('change', fill);
  f.elements.tipo.addEventListener('input', function () {
    var t = TIPI.filter(function (x) { return x[1].toLowerCase() === f.elements.tipo.value.trim().toLowerCase(); })[0];
    if (t) { f.elements.categoria.value = catTipo(t); fill(); } auto();
  });
  f.elements.emissione.addEventListener('input', auto);
  f.elements.scadenza.addEventListener('input', function () { manual = true; calcolata = false; $('#calc').hidden = true; });
  f.addEventListener('submit', function (ev) {
    ev.preventDefault();
    var o = {}; ['categoria', 'sotto', 'tipo', 'titolo', 'intestatario', 'numero', 'ente', 'emissione', 'scadenza', 'note'].forEach(function (k) { o[k] = f.elements[k].value.trim(); });
    if (!o.titolo) o.titolo = [o.tipo, o.intestatario].filter(Boolean).join(' – ') || (cur.file ? cur.file.name : '') || 'Documento';
    o.calcolata = !!o.scadenza && calcolata && !manual;
    var d = doc || { id: uid(), createdAt: Date.now() };
    Object.keys(o).forEach(function (k) { d[k] = o[k]; }); if (!d.sotto) delete d.sotto;
    var after = function () { if (!doc) db.docs.push(d); closeModal(); save(); toast('Salvato'); if (info) next(); };
    if (cur.file) {
      d.file = { name: cur.file.name, type: cur.file.type || 'application/octet-stream', size: cur.file.size };
      fput(d.id, cur.file).then(after, function () { toast('Non riesco a salvare il file su questo dispositivo'); });
    } else after();
  });
  // lettura AI
  var st = $('#aistat');
  function say(cls, t) { st.hidden = false; st.className = 'aistat ' + cls; st.textContent = t; }
  function leggi() {
    if (!cur.file) return;
    if (!localStorage.getItem(AKEY)) { say('', 'Lettura automatica non attiva: compila a mano o inserisci la chiave API in Altro.'); }
    else {
      say('', 'Leggo il documento…');
      leggiAI(cur.file).then(function (r) {
        if (!document.body.contains(f)) return;
        var set = function (k, val) { var el = f.elements[k]; if (el && val && !el.value) el.value = val; };
        var okd = function (s) { return parse(s) ? s : ''; };
        if (!ui.catPre && !ui.soc && r.categoria && CATS.some(function (c) { return c[0] === r.categoria; })) f.elements.categoria.value = r.categoria; fill();
        set('tipo', r.tipo); set('intestatario', r.intestatario); set('numero', r.numero); set('ente', r.ente);
        set('emissione', okd(r.data_emissione)); set('note', r.note);
        if (okd(r.data_scadenza) && !f.elements.scadenza.value) { f.elements.scadenza.value = r.data_scadenza; manual = true; }
        else if (!f.elements.scadenza.value) { manual = false; auto(); }
        var t = TIPI.filter(function (x) { return x[1].toLowerCase() === f.elements.tipo.value.trim().toLowerCase(); })[0];
        if (t && !ui.catPre && !ui.soc) { f.elements.categoria.value = catTipo(t); fill(); }
        say('ok', 'Dati letti dal documento: controlla prima di salvare.');
      }).catch(function (e) {
        if (!document.body.contains(f)) return;
        say('err', e.message === 'nokey' ? 'Chiave API mancante.' : 'Lettura non riuscita: ' + e.message + '. Compila a mano.');
      });
    }
  }
  ui.leggiForm = leggi;
  if (cur.file && !doc) leggi();
}

function fileLine(cur) {
  var fl = cur.file ? { name: cur.file.name, size: cur.file.size } : cur.keep;
  return (fl ? '<span>' + esc(fl.name) + ' · ' + fsize(fl.size) + '</span>' : '<span class="muted">Nessun file allegato</span>') + ' <button type="button" class="btn sm sec2" data-act="form-file">' + (fl ? 'Cambia file' : 'Scegli file') + '</button>';
}
function next() {
  if (!queue.length) return;
  var f = queue.shift(); qn++; docForm(null, f, { n: qn, tot: qtot });
}
function startQueue(files) {
  queue = Array.prototype.slice.call(files); qn = 0; qtot = queue.length; if (qtot) next();
}

function dettaglio(id) {
  var d = docById(id); if (!d) return;
  var row = function (k, val, cp) { return val ? '<dt>' + k + '</dt><dd>' + esc(val) + '</dd>' + (cp ? '<button type="button" class="btn sec2 cp" data-act="cp" data-v="' + esc(val) + '">Copia</button>' : '<span></span>') : ''; };
  var st = stato(d), col = { scaduto: 'red', urgente: 'org', valido: 'grn', senza: '' }[st];
  openModal('<h2>' + esc(d.titolo) + '</h2><p style="margin:-8px 0 12px"><span class="pill ' + col + '">' + (d.scadenza ? giorniTxt(d) : 'Nessuna scadenza') + '</span></p>' +
    '<dl class="dl">' + row('Categoria', d.categoria) + row('Tipo', d.tipo, 1) + row('Intestatario', d.intestatario, 1) + row('Numero', d.numero, 1) + row('Rilasciato da', d.ente, 1) +
    row('Emissione', d.emissione ? fmt(d.emissione) : '', 1) + (d.scadenza ? '<dt>Scadenza</dt><dd>' + fmt(d.scadenza) + (d.calcolata ? '<span class="calc">calcolata</span>' : '') + '</dd><button type="button" class="btn sec2 cp" data-act="cp" data-v="' + fmt(d.scadenza) + '">Copia</button>' : '') +
    row('Note', d.note, 1) + (d.file ? '<dt>File</dt><dd>' + esc(d.file.name) + '<br><span class="muted small">' + fsize(d.file.size) + '</span></dd><span></span>' : '') + '</dl>' +
    '<div class="bar-actions">' + (d.file ? '<button class="btn sm" data-act="apri-file" data-id="' + esc(id) + '">Apri file</button><button class="btn sm sec2" data-act="scarica-file" data-id="' + esc(id) + '">Scarica</button>' : '') +
    '<button class="btn sm sec2" data-act="modifica" data-id="' + esc(id) + '">Modifica</button><button class="btn sm sec2" data-act="sostituisci" data-id="' + esc(id) + '">' + (d.file ? 'Sostituisci file' : 'Allega file') + '</button></div>' +
    '<div class="foot" style="justify-content:space-between"><button class="btn dng sm" data-act="elimina" data-id="' + esc(id) + '">Elimina</button><button class="btn sec2" data-act="chiudi">Chiudi</button></div>');
}

/* ---------------------------------------------------------------- calendario, backup */
function icsEsc(s) { return String(s || '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n'); }
function ics() {
  var l = db.docs.filter(function (d) { return parse(d.scadenza); });
  if (!l.length) { toast('Nessuna scadenza da esportare'); return; }
  var L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Edilizia Crocioni//Archivio Ditta//IT', 'CALSCALE:GREGORIAN', 'X-WR-CALNAME:Scadenze Edilizia Crocioni'];
  var stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
  l.forEach(function (d) {
    var a = d.scadenza.replace(/-/g, ''), b = iso(new Date(parse(d.scadenza).getTime() + 90000000)).replace(/-/g, '');
    L.push('BEGIN:VEVENT', 'UID:' + d.id + '@archivio-ditta', 'DTSTAMP:' + stamp, 'DTSTART;VALUE=DATE:' + a, 'DTEND;VALUE=DATE:' + b,
      'SUMMARY:' + icsEsc('Scade: ' + d.titolo + (d.intestatario && d.titolo.indexOf(d.intestatario) < 0 ? ' (' + d.intestatario + ')' : '')),
      'DESCRIPTION:' + icsEsc([d.tipo, d.numero ? 'N. ' + d.numero : '', d.ente].filter(Boolean).join(' – ')),
      'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + icsEsc('Scadenza tra ' + db.settings.avviso + ' giorni: ' + d.titolo), 'TRIGGER:-P' + db.settings.avviso + 'D', 'END:VALARM',
      'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + icsEsc('Scadenza tra 7 giorni: ' + d.titolo), 'TRIGGER:-P7D', 'END:VALARM',
      (function(){var m='';try{m=localStorage.getItem('piattaforma_email')||''}catch(e){}return m?['BEGIN:VALARM','ACTION:EMAIL','SUMMARY:'+icsEsc('Scadenza tra '+db.settings.avviso+' giorni: '+d.titolo),'DESCRIPTION:'+icsEsc('Promemoria scadenza'),'ATTENDEE:mailto:'+m,'TRIGGER:-P'+db.settings.avviso+'','END:VALARM'].join('\r\n'):'BEGIN:VALARM\r\nACTION:DISPLAY\r\nDESCRIPTION:Scadenza\r\nTRIGGER:-P1D\r\nEND:VALARM'})(),
      'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + icsEsc('Scade oggi: ' + d.titolo), 'TRIGGER:PT8H', 'END:VALARM', 'END:VEVENT');
  });
  L.push('END:VCALENDAR');
  download(new Blob([L.join('\r\n')], { type: 'text/calendar' }), 'scadenze-crocioni.ics'); toast(l.length + ' scadenze nel file del calendario');
}
var JSZIP = 'https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js';
/* documenti di lavoratori autonomi e ditte esterne (dentro personale_v1) */
function extDocs(pj) { try { var p = JSON.parse(pj) || {}, o = []; ['autonomi', 'ditte'].forEach(function (k) { (Array.isArray(p[k]) ? p[k] : []).forEach(function (x) { (Array.isArray(x.docs) ? x.docs : []).forEach(function (d) { o.push(d); }); }); }); return o; } catch (e) { return []; } }
function persLS() { try { return localStorage.getItem('personale_v1') || ''; } catch (e) { return ''; } }
function creaZip() {
  return loadScript(JSZIP).then(function () {
    var z = new window.JSZip(); z.file('dati.json', JSON.stringify(db, null, 1)); z.file('personale.json', persLS() || '{"persone":[]}');
    var ex = {}; ['piattaforma_email', 'piattaforma_delpass'].forEach(function (k) { try { var v = localStorage.getItem(k); if (v) ex[k] = v; } catch (e) { } });
    z.file('impostazioni.json', JSON.stringify(ex));
    return Promise.all(db.docs.concat(extDocs(persLS())).filter(function (d) { return d.file; }).map(function (d) { return fgetOn(d.id).then(function (b) { if (b) z.file('files/' + d.id, b); }); })).then(function () { return z.generateAsync({ type: 'blob' }); });
  });
}
function backup() {
  toast('Preparo il backup…');
  creaZip().then(function (blob) {
    download(blob, 'archivio-ditta-' + iso(today()) + '.zip'); db.settings.lastBackup = Date.now(); save(); toast('Backup scaricato');
  }).catch(function () {
    var per = null; try { per = JSON.parse(persLS()); } catch (e) { }
    download(new Blob([JSON.stringify(Object.assign({}, db, { personale: per }), null, 1)], { type: 'application/json' }), 'archivio-ditta-dati-' + iso(today()) + '.json');
    toast('Senza rete scarico solo i dati, non i file');
  });
}


/* ---- PDF dei dati ditta (scelta con spunte) + condivisione */
var PDF_CDN = 'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js';
function logoData() {
  return new Promise(function (ok) {
    var i = new Image();
    i.onload = function () { var c = document.createElement('canvas'); c.width = i.naturalWidth; c.height = i.naturalHeight; c.getContext('2d').drawImage(i, 0, 0); ok({ d: c.toDataURL('image/png'), w: i.naturalWidth, h: i.naturalHeight }); };
    i.onerror = function () { ok(null); }; i.src = 'logo.png';
  });
}
function creaPdfDitta(dati, docs) {
  return Promise.all([window.jspdf ? 0 : loadScript(PDF_CDN), logoData()]).then(function (v) {
    var logo = v[1], pdf = new window.jspdf.jsPDF({ unit: 'mm', format: 'a4', compress: true }), BLU = [26, 44, 128], L = 15, R = 195, y = 14;
    if (logo) { var lh = 30, lw = lh * logo.w / logo.h; pdf.addImage(logo.d, 'PNG', L, y, lw, lh); }
    pdf.setFont('helvetica', 'bold'); pdf.setFontSize(15); pdf.setTextColor(BLU[0], BLU[1], BLU[2]); pdf.text('EDILIZIA CROCIONI snc', R, y + 12, { align: 'right' });
    pdf.setFont('helvetica', 'normal'); pdf.setFontSize(10); pdf.setTextColor(90, 100, 120); pdf.text('Dati e documenti dell\'impresa', R, y + 19, { align: 'right' });
    y = 52; pdf.setDrawColor(BLU[0], BLU[1], BLU[2]); pdf.setLineWidth(0.6); pdf.line(L, y - 4, R, y - 4);
    function nuova(h) { if (y + h > 275) { pdf.addPage(); y = 20; } }
    function titolo(t) { nuova(20); pdf.setFont('helvetica', 'bold'); pdf.setFontSize(12); pdf.setTextColor(BLU[0], BLU[1], BLU[2]); pdf.text(t.toUpperCase(), L, y); pdf.setDrawColor(200, 205, 220); pdf.setLineWidth(0.3); pdf.line(L, y + 2, R, y + 2); y += 9; }
    if (dati.length) {
      titolo('Dati ditta');
      dati.forEach(function (x) {
        pdf.setFont('helvetica', 'normal'); pdf.setFontSize(10); var kk = pdf.splitTextToSize(String(x.label), 56), tt = pdf.splitTextToSize(String(x.value), 112), n = Math.max(kk.length, tt.length); nuova(n * 5.5 + 2);
        pdf.setTextColor(110, 118, 140); pdf.text(kk, L, y);
        pdf.setFont('helvetica', 'bold'); pdf.setTextColor(20, 25, 45); pdf.text(tt, 76, y); y += n * 5.5 + 1.5;
      });
      y += 6;
    }
    if (docs.length) {
      titolo('Documenti e attestati');
      var cols = [[L, 'Documento'], [88, 'Numero'], [118, 'Emissione'], [142, 'Scadenza'], [166, 'Stato']];
      var head = function () { pdf.setFillColor(BLU[0], BLU[1], BLU[2]); pdf.rect(L, y - 5, R - L, 7.5, 'F'); pdf.setFont('helvetica', 'bold'); pdf.setFontSize(9); pdf.setTextColor(255, 255, 255); cols.forEach(function (c) { pdf.text(c[1], c[0] + 1.5, y); }); y += 6; };
      head();
      var posPrec = null, zi = 0;
      docs.forEach(function (d) {
        var pos = posDoc(d);
        if (pos !== posPrec) { posPrec = pos; zi = 0; if (y + 20 > 275) { pdf.addPage(); y = 20; head(); } y += 1.5; pdf.setFillColor(214, 222, 245); pdf.rect(L, y - 4.5, R - L, 6.5, 'F'); pdf.setFont('helvetica', 'bold'); pdf.setFontSize(9); pdf.setTextColor(BLU[0], BLU[1], BLU[2]); pdf.text(lat1(pos), L + 1.5, y); y += 6; }
        var i = zi++;
        var st = stato(d), col = st === 'scaduto' ? [200, 30, 30] : st === 'urgente' ? [210, 110, 0] : st === 'valido' ? [20, 130, 60] : [110, 118, 140];
        var nome = pdf.splitTextToSize(String(d.titolo || d.tipo || 'Documento') + (d.intestatario ? ' - ' + d.intestatario : ''), 68), num = pdf.splitTextToSize(String(d.numero || '-'), 28);
        var stt = pdf.splitTextToSize(st === 'senza' ? 'Senza scadenza' : giorniTxt(d), 28);
        var n = Math.max(nome.length, num.length, stt.length), h = n * 4.6 + 3;
        if (y + h > 275) { pdf.addPage(); y = 20; head(); }
        if (i % 2 === 0) { pdf.setFillColor(242, 244, 250); pdf.rect(L, y - 4.2, R - L, h, 'F'); }
        pdf.setFont('helvetica', 'bold'); pdf.setFontSize(9); pdf.setTextColor(20, 25, 45); pdf.text(nome, cols[0][0] + 1.5, y);
        pdf.setFont('helvetica', 'normal'); pdf.text(num, cols[1][0] + 1.5, y);
        pdf.text(d.emissione ? fmt(d.emissione) : '-', cols[2][0] + 1.5, y); pdf.text(d.scadenza ? fmt(d.scadenza) : '-', cols[3][0] + 1.5, y);
        pdf.setFont('helvetica', 'bold'); pdf.setTextColor(col[0], col[1], col[2]); pdf.text(stt, cols[4][0] + 1.5, y);
        y += h;
      });
    }
    var tot = pdf.getNumberOfPages(), o = new Date(), data = pad(o.getDate()) + '/' + pad(o.getMonth() + 1) + '/' + o.getFullYear();
    for (var k = 1; k <= tot; k++) {
      pdf.setPage(k); pdf.setFont('helvetica', 'normal'); pdf.setFontSize(8); pdf.setTextColor(130, 135, 150);
      pdf.setDrawColor(200, 205, 220); pdf.setLineWidth(0.3); pdf.line(15, 284, 195, 284);
      pdf.text('Edilizia Crocioni snc - Generato il ' + data, 15, 289); pdf.text('Pagina ' + k + ' di ' + tot, 195, 289, { align: 'right' });
    }
    return pdf;
  });
}
function datiPdf() { return db.ditta.filter(function (x) { return x.value; }).concat(ibanVoci().map(function (x, i) { return { id: 'ib' + i, label: x[0], value: x[1] }; })); }
function posDoc(d) { var c = String(d.categoria || 'Altro'), p = d.sotto ? sottoPath(d.sotto) : ''; return p ? c + ' / ' + p : c; }
function ordCat(c) { var i = CATS.map(function (x) { return x[0]; }).indexOf(c); return i < 0 ? 999 : i; }
function ordPos(a, b) { return ordCat(a.categoria) - ordCat(b.categoria) || posDoc(a).localeCompare(posDoc(b), 'it') || String(a.titolo || a.tipo || '').localeCompare(String(b.titolo || b.tipo || ''), 'it'); }
function gruppoDoc(nm, lista, vuoto, tn) {
  if (!lista.length) return '<p class="muted small">' + vuoto + '</p>';
  var gr = [], idx = {};
  lista.slice().sort(ordPos).forEach(function (d) { var k = posDoc(d); if (idx[k] == null) { idx[k] = gr.length; gr.push({ k: k, l: [] }); } gr[idx[k]].l.push(d); });
  return tn(nm) + '<div class="checks" style="max-height:48vh;margin-bottom:14px">' + gr.map(function (g, gi) {
    return '<div style="margin:8px 0 2px;padding:5px 8px;background:rgba(120,140,220,.16);border-radius:8px;font-weight:700"><label style="display:flex;gap:8px;align-items:center"><input type="checkbox" data-grp="' + gi + '">📁 ' + esc(g.k) + ' <span class="muted small">(' + g.l.length + ')</span></label></div>' + g.l.map(function (d) {
      var tit = d.titolo || d.tipo || 'Documento', nome = d.intestatario && String(tit).toLowerCase().indexOf(String(d.intestatario).toLowerCase()) < 0 ? ' · ' + esc(d.intestatario) : '';
      return '<label style="padding-left:18px"><input type="checkbox" name="' + nm + '" data-g="' + gi + '" value="' + esc(d.id) + '">' + esc(tit) + nome + ' <span class="muted small">' + (d.scadenza ? fmt(d.scadenza) : 'senza scadenza') + '</span> ' + (d.file ? '<span class="pill ok">📎 file</span>' : '<span class="pill">nessun file caricato</span>') + '</label>';
    }).join('');
  }).join('') + '</div>';
}
function gruppoDocOld(nm, lista, vuoto, tn) {
  if (!lista.length) return '<p class="muted small">' + vuoto + '</p>';
  return tn(nm) + '<div class="checks" style="max-height:26vh;margin-bottom:14px">' + lista.map(function (d) {
    var tit = d.titolo || d.tipo || 'Documento', nome = d.intestatario && String(tit).toLowerCase().indexOf(String(d.intestatario).toLowerCase()) < 0 ? ' · ' + esc(d.intestatario) : '';
    return '<label><input type="checkbox" name="' + nm + '" value="' + esc(d.id) + '">' + esc(tit) + nome + ' <span class="muted small">' + (d.scadenza ? fmt(d.scadenza) : 'senza scadenza') + '</span> ' + (d.file ? '<span class="pill ok">📎 file</span>' : '<span class="pill">nessun file caricato</span>') + '</label>';
  }).join('') + '</div>';
}
function dialogoPdfDitta() {
  var dati = datiPdf(), docs = db.docs.slice().sort(function (a, b) { return String(a.tipo || '').localeCompare(String(b.tipo || ''), 'it'); });
  var chk = function (nm, val, lab, on) { return '<label><input type="checkbox" name="' + nm + '" value="' + esc(val) + '"' + (on ? ' checked' : '') + '>' + lab + '</label>'; };
  var tn = function (g) { return '<div class="bar-actions" style="margin:0 0 6px"><button type="button" class="btn sm sec2" data-act="selg" data-v="' + g + ':1">Seleziona tutti</button><button type="button" class="btn sm sec2" data-act="selg" data-v="' + g + ':0">Nessuno</button></div>'; };
  var em = ''; try { em = localStorage.getItem('piattaforma_email') || ''; } catch (e) { }
  openModal('<h2>PDF dati ditta</h2><form id="frm" novalidate>' +
    '<h3 style="margin:0 0 6px">Dati ditta</h3>' + (dati.length ? tn('dt') + '<div class="checks" style="max-height:28vh;margin-bottom:14px">' + dati.map(function (x) { return chk('dt', x.id, esc(x.label) + ': <b>' + esc(x.value) + '</b>', 1); }).join('') + '</div>' : '<p class="muted small">Nessun dato compilato.</p>') +
    '<h3 style="margin:0 0 6px">Legale rappresentante</h3><div class="checks" style="max-height:none;margin-bottom:14px"><label><input type="radio" name="lg" value="">Non inserire</label>' + db.legali.persone.map(function (s) { return '<label><input type="radio" name="lg" value="' + esc(s.id) + '"' + (s.id === db.legali.sel ? ' checked' : '') + '>' + esc(s.nome) + '</label>'; }).join('') + '</div>' +
    '<h3 style="margin:0 0 6px">Documenti, organizzati come le cartelle dell\'archivio</h3>' + gruppoDoc('dc', docs, 'Nessun documento in archivio.', tn) +
    '<h3 style="margin:0 0 6px">Allegati</h3><div class="checks" style="max-height:none;margin-bottom:14px">' + chk('al', '1', 'Allega i file originali dei documenti scelti', 0) + '<label><input type="radio" name="md" value="uno" checked>Tutto in un unico PDF</label><label><input type="radio" name="md" value="sep">File separati</label></div><p class="hint">Gli allegati si aggiungono solo ai documenti scelti qui sopra. Word ed Excel non si possono unire al PDF: restano file separati.</p>' +
    '<label>E-mail del destinatario<input id="pdfmail" type="email" placeholder="nome@esempio.it" value="' + esc(em) + '"></label>' +
    '<div class="foot" style="flex-wrap:wrap"><button type="button" class="btn sec2" data-act="chiudi">Annulla</button><button class="btn sec2" type="submit" value="scarica">Scarica PDF</button><button class="btn" type="submit" value="gmail">Apri Gmail</button><button class="btn sec2" type="submit" value="mail">Altre app</button></div></form>');
  $('#frm').addEventListener('change', function (ev) { var g = ev.target.getAttribute && ev.target.getAttribute('data-grp'); if (g == null) return; Array.prototype.forEach.call(document.querySelectorAll('#frm input[data-g="' + g + '"]'), function (i) { i.checked = ev.target.checked; }); });
  $('#frm').addEventListener('submit', function (ev) {
    ev.preventDefault();
    var vals = function (nm) { return Array.prototype.slice.call(document.querySelectorAll('#frm input[name="' + nm + '"]:checked')).map(function (i) { return i.value; }); };
    var ids = vals('dt'), dd = vals('dc').concat(vals('ds')), azione = ev.submitter && ev.submitter.value, to = $('#pdfmail').value.trim();
    var lgSel = document.querySelector('#frm input[name="lg"]:checked'), lgId = lgSel ? lgSel.value : '';
    if (!ids.length && !dd.length && !lgId) { toast('Scegli almeno una voce'); return; }
    if ((azione === 'mail' || azione === 'gmail') && to) { try { localStorage.setItem('piattaforma_email', to); } catch (e) { } }
    var selD = legaleVoci(db.legali.persone.filter(function (s) { return s.id === lgId; })[0] || { }).map(function (x, i) { return { id: 'l' + i, label: x[0], value: x[1] }; }).concat(datiPdf().filter(function (x) { return ids.indexOf(x.id) >= 0 && x.value; })), selC = db.docs.filter(function (d) { return dd.indexOf(d.id) >= 0; }).sort(ordPos);
    var allega = vals('al').length > 0, sep = !!document.querySelector('#frm input[name="md"][value="sep"]:checked');
    closeModal(); toast('Preparo il PDF…');
    var nome = 'Dati-ditta-Crocioni-' + iso(today()) + '.pdf', oggetto = 'Edilizia Crocioni snc - dati e documenti', corpo = (function () { var h = new Date().getHours(); return h >= 5 && h < 13 ? 'Buongiorno' : h >= 13 && h < 18 ? 'Buon pomeriggio' : 'Buonasera'; })() + ',\n\nin allegato i dati e i documenti richiesti.\n\nCordiali saluti\nEdilizia Crocioni snc';
    var rep = { senza: [], nonunibili: [], tot: 0 };
    creaPdfDitta(selD, selC).then(function (pdf) {
      var base = pdf.output('blob');
      if (!allega) return { files: [{ blob: base, name: nome }], saltati: 0 };
      var conFile = selC.filter(function (d) { return d.file; }); rep.senza = selC.filter(function (d) { return !d.file; }).map(function (d) { return d.titolo || d.tipo; }); rep.tot = conFile.length;
      if (sep) return Promise.all(conFile.map(function (d) { return fgetOn(d.id).then(function (b) { return b ? { blob: b, name: d.file.name || (d.titolo + '.pdf') } : null; }); })).then(function (l) { return { files: [{ blob: base, name: nome }].concat(l.filter(Boolean)), saltati: 0 }; });
      return unisciPdf(base, conFile).then(function (r) { return { files: [{ blob: r.blob, name: nome }], saltati: r.saltati, nomi: r.nomi }; });
    }).then(function (r) {
      if (allega) { var np = r.nomi || []; if (rep.senza.length || np.length) setTimeout(function () { openModal('<h2>Attenzione sugli allegati</h2>' + (rep.senza.length ? '<p><b>Senza file caricato in archivio</b> (non c\'è nulla da allegare):<br>' + rep.senza.map(esc).join('<br>') + '</p>' : '') + (np.length ? '<p><b>Non inseriti nel PDF</b> (formato non unibile o file rovinato, allegali a parte):<br>' + np.map(esc).join('<br>') + '</p>' : '') + '<div class="foot"><button class="btn" data-act="chiudi">Ho capito</button></div>'); }, 900); }
      var fl = r.files, files = fl.map(function (f) { return new File([f.blob], f.name, { type: f.blob.type || 'application/octet-stream' }); });
      var scarica = function () { fl.forEach(function (f, k) { setTimeout(function () { download(f.blob, f.name); }, k * 400); }); };
      if (azione !== 'mail' && azione !== 'gmail') { scarica(); toast(fl.length > 1 ? fl.length + ' file scaricati' : 'PDF scaricato'); return; }
      if (azione === 'gmail') {
        scarica();
        window.open('https://mail.google.com/mail/?view=cm&fs=1&to=' + encodeURIComponent(to) + '&su=' + encodeURIComponent(oggetto) + '&body=' + encodeURIComponent(corpo), '_blank');
        toast('Scaricato: allega il file in Gmail'); return;
      }
      if (navigator.canShare && navigator.canShare({ files: files })) {
        return navigator.share({ files: files, title: oggetto, text: corpo }).catch(function (e) { if (e && e.name !== 'AbortError') toast('Condivisione non riuscita'); });
      }
      scarica();
      openModal('<h2>File pronti</h2><p>I file sono stati scaricati. Da questo dispositivo l\'allegato non si aggiunge da solo: apri la e-mail e allega quanto scaricato dalla cartella Download.</p><div class="foot"><button class="btn sec2" data-act="chiudi">Chiudi</button><button class="btn" data-act="apri-gmail" data-to="' + esc(to) + '" data-su="' + esc(oggetto) + '" data-body="' + esc(corpo) + '">Apri Gmail</button><button class="btn sec2" data-act="apri-posta" data-to="' + esc(to) + '" data-su="' + esc(oggetto) + '" data-body="' + esc(corpo) + '">Altra posta</button></div>');
    }, function () { toast('Per creare il PDF serve la connessione a internet'); });
  });
}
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
function unisciPdf(base, docs) {
  return loadScript('https://cdnjs.cloudflare.com/ajax/libs/pdf-lib/1.17.1/pdf-lib.min.js').then(function () {
    var PL = window.PDFLib, saltati = 0, nomi = [];
    return PL.PDFDocument.create().then(function (out) {
      var add = function (bytes) { return window.aggiungiPdf(out, PL, bytes); };
      var seq = base.arrayBuffer().then(add);
      docs.forEach(function (d) {
        seq = seq.then(function () { return fgetOn(d.id); }).then(function (b) {
          if (!b) { saltati++; nomi.push((d.titolo || d.tipo) + ' (file mancante su questo dispositivo)'); return; }
          var t = (b.type || (d.file && d.file.type) || '').toLowerCase(), nm = ((d.file && d.file.name) || '').toLowerCase();
          if (t.indexOf('pdf') >= 0 || /\.pdf$/.test(nm)) return b.arrayBuffer().then(add).catch(function () { saltati++; nomi.push(d.titolo || d.tipo); });
          if (t.indexOf('image') === 0) return immaginePng(b).then(function (im) {
            return out.embedJpg(im.bytes).then(function (img) {
              var W = 595, H = 842, m = 28, s = Math.min((W - 2 * m) / im.w, (H - 2 * m) / im.h, 1), w = im.w * s, h = im.h * s, pg = out.addPage([W, H]);
              pg.drawImage(img, { x: (W - w) / 2, y: (H - h) / 2, width: w, height: h });
            });
          }).catch(function () { saltati++; nomi.push(d.titolo || d.tipo); });
          saltati++; nomi.push(d.titolo || d.tipo);
        });
      });
      return seq.then(function () { return out.save(); }).then(function (u8) { return { blob: new Blob([u8], { type: 'application/pdf' }), saltati: saltati, nomi: nomi }; });
    });
  });
}


/* ---------------------------------------------------------------- scadenziario di una categoria (sempre aggiornato, modificabile, in PDF) */
function righeScad(cat) {
  var r = db.docs.filter(function (d) { return d.categoria === cat; }).map(function (d) {
    var pers = String(d.intestatario || '').trim() || (d.sotto ? sottoPath(d.sotto).split(' / ')[0] : '') || '—';
    return { d: d, pers: pers, corso: String(d.tipo || d.titolo || 'Documento'), g: days(d.scadenza) };
  });
  var cmpS = function (a, b) { if (a.g === null && b.g === null) return 0; if (a.g === null) return 1; if (b.g === null) return -1; return a.g - b.g; };
  var cmpP = function (a, b) { return a.pers.localeCompare(b.pers, 'it') || cmpS(a, b); };
  var inner = ui.scadOrd === 'pers' ? cmpP : function (a, b) { return cmpS(a, b) || a.pers.localeCompare(b.pers, 'it'); };
  r.sort(function (a, b) { return a.corso.localeCompare(b.corso, 'it') || inner(a, b); });
  return r;
}
function apriScad() {
  var cat = ui.scadCat || ui.catSel, righe = righeScad(cat), sc = 0, ur = 0;
  righe.forEach(function (x) { var s = stato(x.d); if (s === 'scaduto') sc++; else if (s === 'urgente') ur++; });
  var old = document.querySelector('#modal .sheet'), pos = old ? old.scrollTop : 0, col = { scaduto: 'red', urgente: 'org', valido: 'grn', senza: '' };
  openModal('<h2>Scadenziario «' + esc(cat) + '»</h2>' +
    '<p class="muted small">Diviso per tipo di corso, con tutti i dipendenti che lo hanno fatto. Sempre aggiornato: si compone da solo con i documenti di questa cartella. ' + righe.length + ' voci · <b style="color:#ff8f8f">' + sc + ' scadute</b> · <b style="color:#ffb066">' + ur + ' in scadenza</b>. Puoi cambiare la data di scadenza direttamente qui sotto.</p>' +
    '<div class="bar-actions" style="margin-bottom:10px"><button class="btn sm ' + (ui.scadOrd === 'pers' ? 'sec2' : '') + '" data-act="scad-ord" data-v="scad">Per scadenza</button><button class="btn sm ' + (ui.scadOrd === 'pers' ? '' : 'sec2') + '" data-act="scad-ord" data-v="pers">Per nome</button></div>' +
    (righe.length ? '<div class="list" style="max-height:52vh;overflow:auto">' + (function () {
      var prec = null, out = '', cnt = {}; righe.forEach(function (x) { cnt[x.corso] = (cnt[x.corso] || 0) + 1; });
      righe.forEach(function (x) {
        if (x.corso !== prec) { prec = x.corso; out += '<div style="margin:10px 0 4px;padding:6px 10px;background:rgba(120,140,220,.18);border-radius:8px;font-weight:700">' + esc(x.corso) + ' <span class="muted small">(' + cnt[x.corso] + ')</span></div>'; }
        var st = stato(x.d);
        out += '<div class="kv" style="flex-wrap:wrap;gap:6px"><div style="flex:1;min-width:150px"><div class="k">' + esc(x.pers) + '</div><div class="v">' + (x.d.emissione ? 'emesso il ' + fmt(x.d.emissione) : 'data di emissione non inserita') + '</div></div>' +
          '<input type="date" data-scad-id="' + esc(x.d.id) + '" value="' + esc(x.d.scadenza || '') + '" style="max-width:150px" aria-label="Scadenza">' +
          '<span class="pill ' + col[st] + '">' + (x.d.scadenza ? giorniTxt(x.d) : 'senza scadenza') + '</span>' +
          '<button class="btn sm sec2" data-act="scad-mod" data-id="' + esc(x.d.id) + '">Modifica</button><button class="btn sm dng" data-act="scad-del" data-id="' + esc(x.d.id) + '">Elimina</button></div>';
      });
      return out;
    })() + '</div>' : '<p class="muted">Nessun documento in questa cartella.</p>') +
    '<div class="foot" style="flex-wrap:wrap"><button class="btn sec2" data-act="chiudi">Chiudi</button><button class="btn" data-act="scad-pdf">Scarica PDF</button></div>');
  var sh = document.querySelector('#modal .sheet'); if (sh) sh.scrollTop = pos;
  var lst = document.querySelector('#modal .list'); if (lst && old) lst.scrollTop = ui.scadScroll || 0;
}
document.addEventListener('change', function (ev) {
  var id = ev.target.getAttribute && ev.target.getAttribute('data-scad-id'); if (!id) return;
  var d = docById(id); if (!d) return;
  var lst = document.querySelector('#modal .list'); ui.scadScroll = lst ? lst.scrollTop : 0;
  d.scadenza = ev.target.value || ''; d.calcolata = false; save(); apriScad();
  toast('Scadenza aggiornata');
});
function creaPdfScad(cat, righe) {
  return Promise.all([window.jspdf ? 0 : loadScript(PDF_CDN), logoData()]).then(function (v) {
    var logo = v[1], pdf = new window.jspdf.jsPDF({ unit: 'mm', format: 'a4', compress: true }), BLU = [26, 44, 128], L = 15, R = 195, y = 14;
    if (logo) { var lh = 26, lw = lh * logo.w / logo.h; pdf.addImage(logo.d, 'PNG', L, y, lw, lh); }
    pdf.setFont('helvetica', 'bold'); pdf.setFontSize(15); pdf.setTextColor(BLU[0], BLU[1], BLU[2]); pdf.text('EDILIZIA CROCIONI snc', R, y + 10, { align: 'right' });
    pdf.setFont('helvetica', 'normal'); pdf.setFontSize(10); pdf.setTextColor(90, 100, 120); pdf.text('Scadenziario - ' + lat1(cat), R, y + 17, { align: 'right' });
    var o = new Date(); pdf.text('Aggiornato al ' + pad(o.getDate()) + '/' + pad(o.getMonth() + 1) + '/' + o.getFullYear(), R, y + 23, { align: 'right' });
    y = 48; pdf.setDrawColor(BLU[0], BLU[1], BLU[2]); pdf.setLineWidth(0.6); pdf.line(L, y - 4, R, y - 4);
    var cols = [[L, 'Persona'], [88, 'Emissione'], [118, 'Scadenza'], [148, 'Stato']];
    var head = function () { pdf.setFillColor(BLU[0], BLU[1], BLU[2]); pdf.rect(L, y - 5, R - L, 7.5, 'F'); pdf.setFont('helvetica', 'bold'); pdf.setFontSize(9); pdf.setTextColor(255, 255, 255); cols.forEach(function (c) { pdf.text(c[1], c[0] + 1.5, y); }); y += 6; };
    head();
    var prec = null, zi = 0, cnt = {}; righe.forEach(function (x) { cnt[x.corso] = (cnt[x.corso] || 0) + 1; });
    righe.forEach(function (x) {
      var d = x.d, st = stato(d), col = st === 'scaduto' ? [200, 30, 30] : st === 'urgente' ? [210, 110, 0] : st === 'valido' ? [20, 130, 60] : [110, 118, 140];
      if (x.corso !== prec) {
        prec = x.corso; zi = 0; if (y + 22 > 275) { pdf.addPage(); y = 20; head(); }
        y += 2; pdf.setFillColor(214, 222, 245); pdf.rect(L, y - 4.5, R - L, 6.8, 'F'); pdf.setFont('helvetica', 'bold'); pdf.setFontSize(10); pdf.setTextColor(BLU[0], BLU[1], BLU[2]);
        pdf.text(lat1(x.corso) + '  (' + cnt[x.corso] + ')', L + 1.5, y); y += 6.5;
      }
      var p1 = pdf.splitTextToSize(lat1(x.pers), 68), stt = pdf.splitTextToSize(lat1(st === 'senza' ? 'Senza scadenza' : giorniTxt(d)), 45), n = Math.max(p1.length, stt.length), h = n * 4.6 + 3, i = zi++;
      if (y + h > 275) { pdf.addPage(); y = 20; head(); }
      if (i % 2 === 0) { pdf.setFillColor(242, 244, 250); pdf.rect(L, y - 4.2, R - L, h, 'F'); }
      pdf.setFont('helvetica', 'bold'); pdf.setFontSize(9); pdf.setTextColor(20, 25, 45); pdf.text(p1, cols[0][0] + 1.5, y);
      pdf.setFont('helvetica', 'normal'); pdf.text(d.emissione ? fmt(d.emissione) : '-', cols[1][0] + 1.5, y);
      pdf.setFont('helvetica', 'bold'); pdf.text(d.scadenza ? fmt(d.scadenza) : '-', cols[2][0] + 1.5, y);
      pdf.setTextColor(col[0], col[1], col[2]); pdf.text(stt, cols[3][0] + 1.5, y); y += h;
    });
    var tot = pdf.getNumberOfPages();
    for (var k = 1; k <= tot; k++) { pdf.setPage(k); pdf.setFont('helvetica', 'normal'); pdf.setFontSize(8); pdf.setTextColor(130, 135, 150); pdf.setDrawColor(200, 205, 220); pdf.setLineWidth(0.3); pdf.line(15, 284, 195, 284); pdf.text('Edilizia Crocioni snc - Scadenziario ' + lat1(cat), 15, 289); pdf.text('Pagina ' + k + ' di ' + tot, 195, 289, { align: 'right' }); }
    return pdf;
  });
}

/* ---------------------------------------------------------------- stampa attestati (dipendenti e soci) */
function nomiDipendenti() { try { return ((JSON.parse(localStorage.getItem('personale_v1')) || {}).persone || []).map(function (p) { return p.nome; }).filter(Boolean); } catch (e) { return []; } }
function tk(s) { return String(s || '').toLowerCase().replace(/[^a-zàèéìòù' ]/g, ' ').split(/\s+/).filter(Boolean); }
function dellaPersona(nome, docs) { var t = tk(nome); if (!t.length) return []; return docs.filter(function (d) { var x = tk(d.intestatario); return x.length && t.every(function (w) { return x.indexOf(w) >= 0; }); }); }
function gruppiAtt(cat) {
  var docs = db.docs.filter(function (d) { return d.categoria === cat; }), usati = {}, out = [];
  var ordD = function (a, b) { var x = days(a.scadenza), y = days(b.scadenza); if (x === null) return 1; if (y === null) return -1; return x - y; };
  var agg = function (nome, ruolo) {
    if (out.some(function (g) { return tk(g.nome).sort().join(' ') === tk(nome).sort().join(' '); })) return;
    var dd = dellaPersona(nome, docs); dd.forEach(function (d) { usati[d.id] = 1; }); out.push({ id: 'g' + out.length, nome: nome, ruolo: ruolo, docs: dd.sort(ordD) });
  };
  nomiDipendenti().sort(function (a, b) { return a.localeCompare(b, 'it'); }).forEach(function (n) { agg(n, 'Dipendente'); });
  db.legali.persone.forEach(function (p) { agg(p.nome, 'Socio'); });
  var altri = {};
  docs.filter(function (d) { return !usati[d.id]; }).forEach(function (d) { var n = (d.intestatario || '').trim() || 'Senza intestatario'; (altri[n] = altri[n] || []).push(d); });
  Object.keys(altri).sort().forEach(function (n) { out.push({ id: 'g' + out.length, nome: n, ruolo: 'Altro intestatario', docs: altri[n].sort(ordD) }); });
  return out;
}
function dialogoPdfAtt() {
  var CATP = ui.catSel || CAT_ATT, G = gruppiAtt(CATP), chk = function (nm, val, lab, on) { return '<label><input type="checkbox" name="' + nm + '" value="' + esc(val) + '"' + (on ? ' checked' : '') + '>' + esc(lab) + '</label>'; };
  if (!G.length) { toast('Non ci sono ancora persone né attestati'); return; }
  openModal('<h2>Stampa «' + esc(CATP) + '»</h2><p class="muted small" style="margin:-8px 0 10px">Elenco dei corsi con le scadenze e, a seguire, i certificati caricati. Scegli una persona per la scheda singola, oppure più persone per l\'elenco cumulativo.</p><form id="frm" novalidate>' +
    '<div class="bar-actions" style="margin:0 0 6px"><button type="button" class="btn sm sec2" data-act="selg" data-v="1">Seleziona tutti</button><button type="button" class="btn sm sec2" data-act="selg" data-v="0">Nessuno</button></div>' +
    '<div class="checks" style="max-height:34vh;margin-bottom:14px">' + G.map(function (g) { return chk('pe', g.id, g.nome + ' · ' + g.ruolo + ' (' + g.docs.length + ')', 1); }).join('') + '</div>' +
    '<div class="checks" style="max-height:none;margin-bottom:14px">' + chk('allega', '1', 'Allega i certificati (file PDF e foto), con un foglio di intestazione per ogni persona', 1) + chk('solo', '1', 'Solo attestati scaduti e in scadenza', 0) + chk('vuoti', '1', 'Includi anche chi non ha attestati', 1) + '</div>' +
    '<div class="foot"><button type="button" class="btn sec2" data-act="chiudi">Annulla</button><button class="btn" type="submit">Scarica PDF</button></div></form>');
  $('#frm').addEventListener('submit', function (ev) {
    ev.preventDefault();
    var vals = function (nm) { return Array.prototype.slice.call(document.querySelectorAll('#frm input[name="' + nm + '"]:checked')).map(function (i) { return i.value; }); };
    var ids = vals('pe'); if (!ids.length) { toast('Scegli almeno una persona'); return; }
    var o = { allega: vals('allega').length > 0, solo: vals('solo').length > 0, vuoti: vals('vuoti').length > 0 };
    var lista = G.filter(function (g) { return ids.indexOf(g.id) >= 0; });
    closeModal(); toast('Preparo il PDF...');
    creaPdfAtt(lista, o, CATP).then(function (r) {
      var nome = lista.length === 1 ? 'Attestati-' + lista[0].nome.replace(/[^A-Za-z0-9]+/g, '-') + '.pdf' : 'Attestati-sicurezza-' + iso(today()) + '.pdf';
      download(r.blob, nome); toast(r.saltati.length ? 'PDF scaricato, ma ' + r.saltati.length + ' file non inclusi: ' + r.saltati.slice(0, 2).join('; ') : 'PDF scaricato');
    }).catch(function () { toast('Per creare il PDF serve la connessione a internet'); });
  });
}
function filtraAtt(g, o) { return g.docs.filter(function (d) { if (!o.solo) return true; var st = stato(d); return st === 'scaduto' || st === 'urgente'; }); }
function creaPdfAtt(gruppi, o, cat) {
  return Promise.all([window.jspdf ? 0 : loadScript(PDF_CDN), logoData()]).then(function (v) {
    var logo = v[1], pdf = new window.jspdf.jsPDF({ unit: 'mm', format: 'a4', compress: true }), BLU = [26, 44, 128], L = 15, R = 195, y = 14;
    if (logo) { var lh = 30, lw = lh * logo.w / logo.h; pdf.addImage(logo.d, 'PNG', L, y, lw, lh); }
    pdf.setFont('helvetica', 'bold'); pdf.setFontSize(15); pdf.setTextColor(BLU[0], BLU[1], BLU[2]); pdf.text('EDILIZIA CROCIONI snc', R, y + 12, { align: 'right' });
    pdf.setFont('helvetica', 'normal'); pdf.setFontSize(10); pdf.setTextColor(90, 100, 120); pdf.text(String(cat || 'Attestati di sicurezza'), R, y + 19, { align: 'right' });
    y = 52; pdf.setDrawColor(BLU[0], BLU[1], BLU[2]); pdf.setLineWidth(0.6); pdf.line(L, y - 4, R, y - 4);
    var nuova = function (h) { if (y + h > 275) { pdf.addPage(); y = 20; } };
    var tot = 0, sc = 0, ur = 0;
    gruppi.forEach(function (g) { filtraAtt(g, o).forEach(function (d) { tot++; var st = stato(d); if (st === 'scaduto') sc++; else if (st === 'urgente') ur++; }); });
    pdf.setFont('helvetica', 'bold'); pdf.setFontSize(18); pdf.setTextColor(20, 25, 45); pdf.text(gruppi.length === 1 ? gruppi[0].nome : 'Riepilogo', L, y + 4); y += 10;
    pdf.setFont('helvetica', 'normal'); pdf.setFontSize(10); pdf.setTextColor(90, 100, 120);
    pdf.text(gruppi.length + (gruppi.length === 1 ? ' persona' : ' persone') + ' · ' + tot + ' attestati · ' + sc + ' scaduti · ' + ur + ' in scadenza (entro ' + db.settings.avviso + ' giorni)', L, y); y += 10;
    var cols = [[L, 'Corso'], [96, 'Emissione'], [122, 'Scadenza'], [148, 'Stato']];
    gruppi.forEach(function (g) {
      var dd = filtraAtt(g, o); if (!dd.length && !o.vuoti) return;
      nuova(30);
      pdf.setFillColor(BLU[0], BLU[1], BLU[2]); pdf.rect(L, y - 5, R - L, 8, 'F');
      pdf.setFont('helvetica', 'bold'); pdf.setFontSize(11); pdf.setTextColor(255, 255, 255); pdf.text(g.nome, L + 2, y + 0.5);
      pdf.setFont('helvetica', 'normal'); pdf.setFontSize(9); pdf.text(g.ruolo, R - 2, y + 0.5, { align: 'right' }); y += 8;
      if (!dd.length) { pdf.setFont('helvetica', 'italic'); pdf.setFontSize(9.5); pdf.setTextColor(120, 125, 140); pdf.text('Nessun attestato caricato.', L + 2, y + 2); y += 11; return; }
      pdf.setFont('helvetica', 'bold'); pdf.setFontSize(8.5); pdf.setTextColor(110, 118, 140); cols.forEach(function (c) { pdf.text(c[1], c[0] + 2, y); }); y += 4;
      dd.forEach(function (d, i) {
        var st = stato(d), col = st === 'scaduto' ? [200, 30, 30] : st === 'urgente' ? [210, 110, 0] : st === 'valido' ? [20, 130, 60] : [110, 118, 140];
        var nome = pdf.splitTextToSize(String(d.tipo || d.titolo || 'Attestato') + (d.numero ? ' - n. ' + d.numero : ''), 76), stt = pdf.splitTextToSize(st === 'senza' ? 'Senza scadenza' : giorniTxt(d), 44);
        var n = Math.max(nome.length, stt.length), h = n * 4.5 + 3; nuova(h);
        if (i % 2 === 0) { pdf.setFillColor(242, 244, 250); pdf.rect(L, y - 3.4, R - L, h, 'F'); }
        pdf.setFont('helvetica', 'bold'); pdf.setFontSize(9); pdf.setTextColor(20, 25, 45); pdf.text(nome, L + 2, y);
        pdf.setFont('helvetica', 'normal'); pdf.text(d.emissione ? fmt(d.emissione) : '-', cols[1][0] + 2, y); pdf.text(d.scadenza ? fmt(d.scadenza) : '-', cols[2][0] + 2, y);
        pdf.setFont('helvetica', 'bold'); pdf.setTextColor(col[0], col[1], col[2]); pdf.text(stt, cols[3][0] + 2, y); y += h;
      });
      y += 7;
    });
    var oggi = new Date(), data = ('0' + oggi.getDate()).slice(-2) + '/' + ('0' + (oggi.getMonth() + 1)).slice(-2) + '/' + oggi.getFullYear(), np = pdf.getNumberOfPages();
    for (var k = 1; k <= np; k++) {
      pdf.setPage(k); pdf.setFont('helvetica', 'normal'); pdf.setFontSize(8); pdf.setTextColor(130, 135, 150); pdf.setDrawColor(200, 205, 220); pdf.setLineWidth(0.3); pdf.line(15, 284, 195, 284);
      pdf.text('Edilizia Crocioni snc - Generato il ' + data, 15, 289); pdf.text('Pagina ' + k + ' di ' + np, 195, 289, { align: 'right' });
    }
    var base = pdf.output('blob');
    if (!o.allega) return { blob: base, saltati: [] };
    var items = []; gruppi.forEach(function (g) { var dd = filtraAtt(g, o).filter(function (d) { return d.file; }); if (dd.length) { items.push({ sep: g }); dd.forEach(function (d) { items.push({ doc: d, g: g }); }); } });
    return unisciAtt(base, items, o);
  });
}
function lat1(s) { return String(s == null ? '' : s).replace(/[^ -ÿ]/g, '?'); }
function unisciAtt(base, items, o) {
  return loadScript('https://cdnjs.cloudflare.com/ajax/libs/pdf-lib/1.17.1/pdf-lib.min.js').then(function () {
    var PL = window.PDFLib, saltati = [];
    return PL.PDFDocument.create().then(function (out) {
      return Promise.all([out.embedFont(PL.StandardFonts.Helvetica), out.embedFont(PL.StandardFonts.HelveticaBold)]).then(function (F) {
        var reg = F[0], bold = F[1], BLU = PL.rgb(0.1, 0.17, 0.5), GR = PL.rgb(0.35, 0.4, 0.5);
        var add = function (bytes) { return window.aggiungiPdf(out, PL, bytes); };
        var sep = function (g) {
          var pg = out.addPage([595, 842]), dd = filtraAtt(g, o).filter(function (d) { return d.file; });
          pg.drawRectangle({ x: 0, y: 842 - 110, width: 595, height: 110, color: BLU });
          pg.drawText(lat1('ATTESTATI'), { x: 40, y: 842 - 50, size: 12, font: reg, color: PL.rgb(0.8, 0.85, 1) });
          pg.drawText(lat1(g.nome), { x: 40, y: 842 - 85, size: 26, font: bold, color: PL.rgb(1, 1, 1) });
          pg.drawText(lat1(g.ruolo + ' - ' + dd.length + (dd.length === 1 ? ' certificato allegato' : ' certificati allegati')), { x: 40, y: 842 - 150, size: 12, font: reg, color: GR });
          var yy = 842 - 190; dd.forEach(function (d) {
            var st = stato(d), col = st === 'scaduto' ? PL.rgb(0.78, 0.12, 0.12) : st === 'urgente' ? PL.rgb(0.82, 0.43, 0) : PL.rgb(0.08, 0.5, 0.24);
            pg.drawText(lat1(String(d.tipo || d.titolo || 'Attestato').slice(0, 62)), { x: 40, y: yy, size: 12, font: bold, color: PL.rgb(0.1, 0.12, 0.2) });
            pg.drawText(lat1(st === 'senza' ? 'Senza scadenza' : 'Scadenza ' + fmt(d.scadenza) + ' - ' + giorniTxt(d)), { x: 40, y: yy - 15, size: 10.5, font: reg, color: col }); yy -= 40;
          });
        };
        var seq = base.arrayBuffer().then(add);
        items.forEach(function (it) {
          if (it.sep) { seq = seq.then(function () { sep(it.sep); }); return; }
          var d = it.doc;
          seq = seq.then(function () { return fgetOn(d.id); }).then(function (b) {
            var nome = (d.tipo || 'Attestato') + ' (' + it.g.nome + ')';
            if (!b) { saltati.push(nome + ': file non su questo dispositivo'); return; }
            var t = (b.type || (d.file && d.file.type) || '').toLowerCase(), nm = String((d.file && d.file.name) || '').toLowerCase();
            if (t.indexOf('pdf') >= 0 || /\.pdf$/.test(nm)) return b.arrayBuffer().then(add).catch(function () { saltati.push(nome); });
            if (t.indexOf('image') === 0) return immaginePng(b).then(function (im) {
              return out.embedJpg(im.bytes).then(function (img) {
                var W = 595, H = 842, m = 28, k = Math.min((W - 2 * m) / im.w, (H - 2 * m - 24) / im.h, 1), w = im.w * k, h = im.h * k, pg = out.addPage([W, H]);
                pg.drawImage(img, { x: (W - w) / 2, y: (H - h) / 2, width: w, height: h });
                pg.drawText(lat1(nome), { x: m, y: 18, size: 9, font: reg, color: GR });
              });
            }).catch(function () { saltati.push(nome); });
            saltati.push(nome);
          });
        });
        return seq.then(function () { return out.save(); }).then(function (u8) { return { blob: new Blob([u8], { type: 'application/pdf' }), saltati: saltati }; });
      });
    });
  });
}

/* ---- backup automatico in una cartella (Chrome/Edge da PC) */
var FSA = !!window.showDirectoryPicker, AUTO = { handle: null, name: '', perm: '' };
function autoDue() { var last = +localStorage.getItem('archivio_auto_last') || 0, f = +localStorage.getItem('archivio_auto_freq') || 7; return Date.now() - last > f * 86400000 - 3600000; }
function autoInit() {
  if (!FSA) return;
  mtx('readonly', function (s) { return s.get('cartella'); }).then(function (h) {
    if (!h) return; AUTO.handle = h; AUTO.name = h.name || 'cartella scelta';
    return h.queryPermission({ mode: 'readwrite' }).then(function (p) { AUTO.perm = p; render(); if (p === 'granted') autoRun(false); });
  }).catch(function () { });
}
async function pulisciVecchi(h) {
  var nomi = []; for await (var e of h.values()) { if (e.kind === 'file' && /^archivio-ditta-\d{4}-\d{2}-\d{2}\.zip$/.test(e.name)) nomi.push(e.name); }
  nomi.sort(); while (nomi.length > 8) await h.removeEntry(nomi.shift());
}
function autoRun(force) {
  if (!AUTO.handle || (!force && !autoDue())) return;
  creaZip().then(function (blob) {
    return AUTO.handle.getFileHandle('archivio-ditta-' + iso(today()) + '.zip', { create: true }).then(function (fh) { return fh.createWritable(); })
      .then(function (w) { return w.write(blob).then(function () { return w.close(); }); }).then(function () { return pulisciVecchi(AUTO.handle); });
  }).then(function () {
    localStorage.setItem('archivio_auto_last', String(Date.now())); db.settings.lastBackup = Date.now(); save(); toast('Backup automatico salvato');
  }).catch(function () { toast('Backup automatico non riuscito'); });
}

function importa() {
  var inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.zip,.json,application/zip,application/json';
  inp.addEventListener('change', function () {
    var f = inp.files[0]; if (!f) return;
    var go = function (nuovo, files, pj) {
      var haDati = db.docs.length + db.ditta.length;
      var fatto = function () {
        db = nuovo; var p = Promise.resolve();
        if (pj) { try { JSON.parse(pj); localStorage.setItem('personale_v1', pj); } catch (e) { } }
        Object.keys(files || {}).forEach(function (id) { p = p.then(function () { return fput(id, files[id]); }); });
        p.then(function () { save(); toast('Dati importati'); }, function () { save(); toast('Dati importati, alcuni file no'); });
      };
      if (haDati) confirmBox('Il ripristino sostituisce i dati presenti su questo dispositivo. Continuare?', fatto, 'Sostituisci'); else fatto();
    };
    var head = new FileReader();
    head.onload = function () { if (new Uint8Array(head.result)[0] === 0x50 && new Uint8Array(head.result)[1] === 0x4B) leggiZip(); else leggiJson(); };
    head.readAsArrayBuffer(f.slice(0, 2));
    function leggiZip() {
      loadScript('https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js').then(function () { return window.JSZip.loadAsync(f); }).then(function (z) {
        var j = z.file('dati.json'); if (!j) throw new Error('x');
        return j.async('string').then(function (t) {
          var nuovo = normalize(JSON.parse(t)), files = {};
          var pz = z.file('personale.json'), iz = z.file('impostazioni.json');
          return (pz ? pz.async('string') : Promise.resolve(null)).then(function (pj) {
            var tutti = nuovo.docs.concat(pj ? extDocs(pj) : []);
            return Promise.all(tutti.filter(function (d) { return d.file && z.file('files/' + d.id); }).map(function (d) {
              return z.file('files/' + d.id).async('blob').then(function (b) { files[d.id] = new Blob([b], { type: d.file.type }); });
            })).then(function () { return iz ? iz.async('string') : null; }).then(function (ij) {
              if (ij) { try { var ex = JSON.parse(ij); Object.keys(ex).forEach(function (k) { if (/^piattaforma_(email|delpass)$/.test(k) && !localStorage.getItem(k)) localStorage.setItem(k, ex[k]); }); } catch (e) { } }
              go(nuovo, files, pj);
            });
          });
        });
      }).catch(function () { toast('File di backup non valido o rete assente'); });
    }
    function leggiJson() {
      var r = new FileReader();
      r.onload = function () { try { var d = JSON.parse(r.result); go(normalize(d), {}, d.personale ? JSON.stringify(d.personale) : null); } catch (e) { toast('File non valido'); } };
      r.readAsText(f);
    }
  });
  inp.click();
}

/* ---------------------------------------------------------------- eventi */
function openFile(id, dl) {
  var d = docById(id);
  fgetOn(id).then(function (b) {
    if (!b) { toast('File non trovato su questo dispositivo: ripristina il backup'); return; }
    var url = URL.createObjectURL(b.type ? b : new Blob([b], { type: d.file.type })), a = document.createElement('a');
    a.href = url; if (dl) a.download = d.file.name; else a.target = '_blank';
    document.body.appendChild(a); a.click(); setTimeout(function () { a.remove(); }, 1000);
  }, function () { toast('Non riesco a leggere il file'); });
}
var ACT = {
  noint: function () { ui.int = ''; render(); },
  goto: function (d) { ui.sotto = null; ui.sel = null; if (d.v === 'doc') ui.catSel = null; ui.catPre = ''; if (ui.soc) { ui.soc = false; ui.int = ''; } ui.tab = d.v; render(); window.scrollTo(0, 0); },
  carica: function () { ui.soc = false; ui.catPre = ''; $('#pick').value = ''; $('#pick').click(); },
  'carica-socio': function (d) { var s = db.legali.persone.filter(function (x) { return x.id === d.id; })[0]; if (!s) return; ui.int = s.nome; ui.soc = true; $('#pick').value = ''; $('#pick').click(); },
  nuovo: function () { ui.catPre = ''; docForm(null, null, null); },
  apri: function (d) { dettaglio(d.id); },
  modifica: function (d) { closeModal(); docForm(docById(d.id), null, null); },
  'form-file': function () {
    var p = $('#pick'), cur = ui.formCur; if (!cur) return;
    var h = function () {
      p.removeEventListener('change', h); var f = p.files[0]; if (!f) return;
      cur.file = f; var fb = $('#filebox'); if (fb) fb.innerHTML = fileLine(cur); toast('File allegato: ' + f.name); if (ui.leggiForm) ui.leggiForm();
    };
    p.value = ''; p.addEventListener('change', h); p.click();
  },
  sostituisci: function (d) {
    var p = $('#pick'), doc = docById(d.id);
    var h = function () {
      p.removeEventListener('change', h); var f = p.files[0]; if (!f) return;
      fput(doc.id, f).then(function () { doc.file = { name: f.name, type: f.type || 'application/octet-stream', size: f.size }; save(); closeModal(); toast('File aggiornato'); }, function () { toast('Salvataggio file non riuscito'); });
    };
    p.value = ''; p.addEventListener('change', h); p.click();
  },
  'apri-file': function (d) { openFile(d.id, false); }, 'scarica-file': function (d) { openFile(d.id, true); },
  elimina: function (d) { var x = docById(d.id); confirmBox('Eliminare «' + x.titolo + '» e il suo file? Non si può annullare.', function () { db.docs = db.docs.filter(function (z) { return z.id !== d.id; }); fdel(d.id).catch(function () { }); save(); toast('Eliminato'); }, 'Elimina'); },
  salta: function () { closeModal(); if (queue.length) next(); },
  fstato: function (d) { ui.stato = ui.stato === d.v ? null : d.v; render(); },
  apricat: function (d) { ui.sotto = null; ui.sel = null; ui.catSel = CATS[+d.v][0]; ui.q = ''; ui.stato = null; render(); window.scrollTo(0, 0); },
  indietro: function () { ui.sel = null; var z = ui.sotto ? subById(ui.sotto) : null; if (z) ui.sotto = z.parent || null; else { ui.sotto = null; if (ATT) location.href = 'index.html'; else ui.catSel = null; } render(); window.scrollTo(0, 0); },
  tcat: function (d) { var n = CATS[+d.v][0]; ui.chiuse[n] = !ui.chiuse[n]; render(); },
  'tcat-tutte': function () { var tuttiChiusi = CATS.every(function (c) { return ui.chiuse[c[0]]; }); CATS.forEach(function (c) { ui.chiuse[c[0]] = !tuttiChiusi; }); render(); },
  'carica-cat': function (d) { ui.soc = false; ui.catPre = CATS[+d.v][0]; $('#pick').value = ''; $('#pick').click(); },
  'nuovo-cat': function (d) { ui.soc = false; ui.catPre = CATS[+d.v][0]; docForm(null, null, null); },
  ncat: function () {
    simpleForm('Nuova categoria', [{ k: 'nome', label: 'Nome della categoria', req: true }], {}, function (o) {
      var n = o.nome.trim(); if (!n) return;
      if (CATS.some(function (c) { return c[0].toLowerCase() === n.toLowerCase(); })) { toast('Esiste già una categoria con questo nome'); return; }
      db.cats.push(n); rebuildCats(db.cats, db.nascoste); ui.chiuse[n] = false; save(); toast('Categoria aggiunta');
    });
  },
  apsub: function (d) { ui.sel = null; ui.sotto = d.v; render(); window.scrollTo(0, 0); },
  nsub: function () {
    simpleForm('Nuova sottocartella in «' + (ui.sotto ? subById(ui.sotto).nome : ui.catSel) + '»', [{ k: 'nome', label: 'Nome della sottocartella', req: true }], {}, function (o) {
      var n = o.nome.trim(); if (!n) return;
      if (figli(ui.catSel, ui.sotto || '').some(function (z) { return z.nome.toLowerCase() === n.toLowerCase(); })) { toast('Esiste già una sottocartella con questo nome'); return; }
      var z = { id: uid(), cat: ui.catSel, nome: n, parent: ui.sotto || '' }; db.sub.push(z); ui.sotto = z.id; save(); toast('Sottocartella creata');
    });
  },
  msub: function (d) {
    var z = db.sub.filter(function (x) { return x.id === d.v; })[0]; if (!z) return;
    simpleForm('Rinomina sottocartella', [{ k: 'nome', label: 'Nome', req: true }], { nome: z.nome }, function (o) {
      var n = o.nome.trim(); if (!n) return;
      if (figli(z.cat, z.parent || '').some(function (x) { return x.id !== z.id && x.nome.toLowerCase() === n.toLowerCase(); })) { toast('Esiste già una sottocartella con questo nome'); return; }
      z.nome = n; save(); toast('Rinominata');
    });
  },
  delsub: function (d) {
    var z = subById(d.v); if (!z) return;
    var ids = discendenti(z.id), dc = db.docs.filter(function (x) { return ids.indexOf(x.sotto) >= 0; }), k = dc.length, ns = ids.length - 1;
    confermaElimina('Eliminare la cartella «' + z.nome + '»?' + (ns ? ' Verranno eliminate anche le sue ' + ns + (ns === 1 ? ' sottocartella' : ' sottocartelle') + '.' : '') + (k ? ' Verranno eliminati anche ' + k + (k === 1 ? ' documento' : ' documenti') + ' e i relativi file.' : '') + ' Non si può annullare.', function () {
      var did = dc.map(function (x) { return x.id; });
      db.docs = db.docs.filter(function (x) { return ids.indexOf(x.sotto) < 0; }); did.forEach(function (id) { fdel(id).catch(function () { }); });
      db.sub = db.sub.filter(function (x) { return ids.indexOf(x.id) < 0; }); ui.sotto = z.parent || null; save(); toast('Cartella eliminata');
    });
  },
  spostasub: function (d) {
    var z = subById(d.v); if (!z) return; var ids = discendenti(z.id);
    dialogoSposta('Sposta «' + z.nome + '» in…', ids, function (x) {
      if (figli(x.cat, x.sub).some(function (q) { return q.id !== z.id && q.nome.toLowerCase() === z.nome.toLowerCase(); })) { toast('Nella destinazione esiste già una cartella con questo nome'); return; }
      z.parent = x.sub || '';
      if (x.cat !== z.cat) { db.sub.forEach(function (q) { if (ids.indexOf(q.id) >= 0) q.cat = x.cat; }); db.docs.forEach(function (q) { if (ids.indexOf(q.sotto) >= 0) q.categoria = x.cat; }); }
      ui.catSel = x.cat; ui.sotto = z.id; save(); toast('Cartella spostata');
    });
  },
  selmode: function () { ui.sel = ui.sel ? null : {}; render(); },
  tsel: function (d) { ui.sel[d.id] = !ui.sel[d.id]; render(); },
  selall: function () {
    var corr = ui.sotto || ''; ui.sel = ui.sel || {};
    var l = db.docs.filter(function (x) { return !isSocio(x) && x.categoria === ui.catSel && (x.sotto || '') === corr; });
    var tutti = l.every(function (x) { return ui.sel[x.id]; }); l.forEach(function (x) { ui.sel[x.id] = !tutti; }); render();
  },
  spostasel: function () {
    var ids = Object.keys(ui.sel || {}).filter(function (k) { return ui.sel[k]; }); if (!ids.length) return;
    dialogoSposta('Sposta ' + ids.length + (ids.length === 1 ? ' documento' : ' documenti') + ' in…', null, function (x) {
      db.docs.forEach(function (q) { if (ids.indexOf(q.id) >= 0) { q.categoria = x.cat; if (x.sub) q.sotto = x.sub; else delete q.sotto; } });
      ui.sel = null; ui.catSel = x.cat; ui.sotto = x.sub || null; save(); toast(ids.length + (ids.length === 1 ? ' documento spostato' : ' documenti spostati'));
    });
  },
  elimsel: function () {
    var ids = Object.keys(ui.sel || {}).filter(function (k) { return ui.sel[k]; }); if (!ids.length) return;
    confermaElimina('Eliminare ' + ids.length + (ids.length === 1 ? ' documento' : ' documenti') + ' e i relativi file? Non si può annullare.', function () {
      db.docs = db.docs.filter(function (x) { return ids.indexOf(x.id) < 0; }); ids.forEach(function (id) { fdel(id).catch(function () { }); });
      ui.sel = null; save(); toast('Eliminati');
    }, 'Elimina');
  },
  orgpers: function () {
    var chiave = function (n) { return String(n || '').toLowerCase().replace(/[^a-zàèéìòù' ]/g, ' ').split(/\s+/).filter(Boolean).sort().join(' '); };
    var fatti = 0, nuove = 0, corr = ui.sotto || '';
    db.docs.forEach(function (x) {
      if (x.categoria !== ui.catSel || isSocio(x) || (x.sotto || '') !== corr || !(x.intestatario || '').trim()) return;
      var k = chiave(x.intestatario), z = figli(ui.catSel, corr).filter(function (q) { return chiave(q.nome) === k; })[0];
      if (!z) { z = { id: uid(), cat: ui.catSel, nome: x.intestatario.trim(), parent: corr }; db.sub.push(z); nuove++; }
      x.sotto = z.id; fatti++;
    });
    save(); toast(fatti ? fatti + ' documenti ordinati in ' + nuove + ' nuove cartelle' : 'Niente da ordinare');
  },
  mcat: function (d) {
    var vecchio = CATS[+d.v][0], k = db.docs.filter(function (x) { return x.categoria === vecchio; }).length;
    simpleForm('Categoria', [{ k: 'nome', label: 'Nome della categoria', req: true }], { nome: vecchio }, function (o) {
      var n = o.nome.trim(); if (!n || n === vecchio) return;
      if (CATS.some(function (c) { return c[0].toLowerCase() === n.toLowerCase(); })) { toast('Esiste già una categoria con questo nome'); return; }
      if (ui.catSel === vecchio) ui.catSel = n; db.cats[db.cats.indexOf(vecchio)] = n; db.docs.forEach(function (x) { if (x.categoria === vecchio) x.categoria = n; }); db.sub.forEach(function (z) { if (z.cat === vecchio) z.cat = n; }); rebuildCats(db.cats, db.nascoste); save(); toast('Rinominata');
    }, '<button type="button" class="btn dng sm" data-act="delcat" data-v="' + d.v + '">Elimina</button>');
  },
  delcat: function (d) {
    var vecchio = CATS[+d.v][0], base = CATS_BASE.some(function (c) { return c[0] === vecchio; }), dc = db.docs.filter(function (x) { return x.categoria === vecchio; }), k = dc.length;
    confermaElimina('Eliminare la categoria «' + vecchio + '»?' + (k ? ' Verranno eliminati anche i suoi ' + k + (k === 1 ? ' documento' : ' documenti') + ' e i relativi file. Non si può annullare.' : ''), function () {
      var ids = dc.map(function (x) { return x.id; });
      db.docs = db.docs.filter(function (x) { return x.categoria !== vecchio; }); db.sub = db.sub.filter(function (z) { return z.cat !== vecchio; });
      ids.forEach(function (id) { fdel(id).catch(function () { }); });
      if (base) { if (db.nascoste.indexOf(vecchio) < 0) db.nascoste.push(vecchio); } else db.cats = db.cats.filter(function (n) { return n !== vecchio; });
      rebuildCats(db.cats, db.nascoste); ui.catSel = null; save(); toast('Categoria eliminata');
    });
  },
  svuotaaltro: function () {
    var dc = db.docs.filter(function (x) { return x.categoria === 'Altro'; }), k = dc.length; if (!k) return;
    confermaElimina('Eliminare tutti i ' + k + (k === 1 ? ' documento' : ' documenti') + ' della cartella Altro e i relativi file? Non si può annullare.', function () {
      var ids = dc.map(function (x) { return x.id; });
      db.docs = db.docs.filter(function (x) { return x.categoria !== 'Altro'; });
      ids.forEach(function (id) { fdel(id).catch(function () { }); });
      ui.catSel = null; save(); toast('Cartella Altro svuotata');
    }, 'Elimina tutto');
  },
  annulla: function () { var f = ui.undo; ui.undo = null; $('#toast').hidden = true; if (f) f(); },
  ripristinacat: function () { db.nascoste = []; rebuildCats(db.cats, db.nascoste); save(); toast('Categorie standard ripristinate'); },
  fcat: function (d) { ui.cat = d.v; render(); },
  cp: function (d) { copy(d.v); },
  chiudi: closeModal,
  nditta: function () { simpleForm('Nuovo dato', [{ k: 'label', label: 'Nome del dato', req: true }, { k: 'value', label: 'Valore', area: true }], {}, function (o) { db.ditta.push({ id: uid(), label: o.label, value: o.value }); save(); }); },
  mditta: function (d) {
    var x = db.ditta.filter(function (z) { return z.id === d.id; })[0];
    simpleForm('Modifica dato', [{ k: 'label', label: 'Nome del dato', req: true }, { k: 'value', label: 'Valore', area: true }], x, function (o) { x.label = o.label; x.value = o.value; save(); },
      '<button type="button" class="btn dng" data-act="eliminad" data-id="' + esc(x.id) + '" style="margin-right:auto">Elimina</button>');
  },
  eliminad: function (d) { var x = db.ditta.filter(function (z) { return z.id === d.id; })[0]; confermaElimina('Eliminare il dato «' + (x ? x.label : '') + '»?', function () { db.ditta = db.ditta.filter(function (z) { return z.id !== d.id; }); save(); toast('Eliminato'); }); },
  copia: function (d) { var x = db.ditta.filter(function (z) { return z.id === d.id; })[0]; if (x) copy(x.value); },
  copiatutto: function () { copy(db.ditta.filter(function (x) { return x.value; }).map(function (x) { return x.label + ': ' + x.value; }).concat(legaleVoci().map(function (x) { return x[0] + ': ' + x[1]; })).concat(ibanVoci().map(function (x) { return x[0] + ': ' + x[1]; })).join('\n')); },
  niban: function () { var n = { id: uid(), banca: '', iban: '' }; db.iban.push(n); ACT.modiban({ id: n.id }); },
  modiban: function (d) {
    var x = db.iban.filter(function (y) { return y.id === d.id; })[0]; if (!x) return;
    simpleForm('IBAN', [{ k: 'banca', label: 'Banca o descrizione (es. Intesa, conto cantieri)' }, { k: 'iban', label: 'IBAN' }], x, function (o) { x.banca = o.banca; x.iban = o.iban.replace(/\s+/g, '').toUpperCase(); save(); toast('Salvato'); },
      db.iban.length > 4 ? '<button type="button" class="btn dng sm" data-act="deliban" data-id="' + esc(x.id) + '">Elimina</button>' : '');
  },
  deliban: function (d) { confermaElimina('Eliminare questo IBAN?', function () { db.iban = db.iban.filter(function (y) { return y.id !== d.id; }); save(); toast('Eliminato'); }); },
  sceglileg: function (d) { db.legali.sel = d.id; save(); },
  copiaval: function (d) { copy(d.v); },
  copialeg: function () { copy(legaleVoci().map(function (x) { return x[0] + ': ' + x[1]; }).join('\n')); },
  modleg: function () { var l = legale(); simpleForm('Legale rappresentante: ' + l.nome, [{ k: 'nome', label: 'Nome e cognome', req: true }, { k: 'nascita', label: 'Data di nascita', type: 'date' }, { k: 'cf', label: 'Codice fiscale' }, { k: 'residenza', label: 'Residenza', area: true }], l, function (o) { l.nome = o.nome; l.nascita = o.nascita; l.cf = (o.cf || '').toUpperCase(); l.residenza = o.residenza; save(); toast('Salvato'); }); },
  campi: function () {
    var have = db.ditta.map(function (x) { return x.label.toLowerCase(); }), n = 0;
    CAMPI_DITTA.forEach(function (c) { if (have.indexOf(c.toLowerCase()) < 0) { db.ditta.push({ id: uid(), label: c, value: '' }); n++; } });
    save(); toast(n ? n + ' campi aggiunti' : 'Hai già tutti i campi');
  },
  pdfditta: function () { dialogoPdfDitta(); },
  'stampa-att': function () { dialogoPdfAtt(); },
  'scad-ord': function (d) { ui.scadOrd = d.v; ui.scadScroll = 0; apriScad(); },
  'scad-del': function (d) { var x = docById(d.id); if (!x) return; confirmBox('Eliminare «' + (x.titolo || x.tipo || 'documento') + '» e il suo file? Non si può annullare.', function () { db.docs = db.docs.filter(function (z) { return z.id !== d.id; }); fdel(d.id).catch(function () { }); save(); toast('Eliminato'); apriScad(); }, 'Elimina'); },
  'scad-mod': function (d) { closeModal(); docForm(docById(d.id), null, null); },
  'scad-pdf': function () { var cat = ui.scadCat || ui.catSel; toast('Preparo il PDF…'); creaPdfScad(cat, righeScad(cat)).then(function (pdf) { download(pdf.output('blob'), 'Scadenziario-' + cat.replace(/[^A-Za-z0-9]+/g, '-') + '-' + iso(today()) + '.pdf'); toast('PDF scaricato'); }, function () { toast('Per creare il PDF serve la connessione a internet'); }); },
  'dati-csv': function () { window.DatiAzienda.esportaCsv(); toast('Dati scaricati (apri con Excel)'); },
  'dati-json': function () { window.DatiAzienda.esportaJson(); toast('Dati scaricati'); },
  scadenziario: function () { ui.scadCat = ui.catSel; apriScad(); },
  attfuori: function () {
    var L = nonCorsi(); if (!L.length) return;
    openModal('<h2>Documenti da spostare</h2><p class="muted small" style="margin:-8px 0 10px">Questi documenti non sono attestati di corsi. Vengono spostati nella cartella adatta al loro tipo, oppure in «Altro». Niente viene cancellato.</p><div class="list" style="max-height:44vh;overflow:auto;margin-bottom:12px">' +
      L.map(function (d) { return '<div class="kv"><div><div class="k">' + esc(d.titolo || d.tipo || 'Documento') + '</div><div class="v">' + esc([d.tipo, d.intestatario].filter(Boolean).join(' · ') || '—') + '</div></div><span class="muted small">→ ' + esc(destNonCorso(d)) + '</span></div>'; }).join('') + '</div>' +
      '<div class="foot"><button class="btn sec2" data-act="chiudi">Annulla</button><button class="btn" data-act="attfuori-ok">Sposta ' + L.length + '</button></div>');
  },
  'attfuori-ok': function () {
    var L = nonCorsi(); L.forEach(function (d) { d.categoria = destNonCorso(d); delete d.sotto; });
    closeModal(); ui.sotto = null; save(); toast(L.length + (L.length === 1 ? ' documento spostato' : ' documenti spostati'));
  },
  selg: function (d) { Array.prototype.forEach.call(document.querySelectorAll('#frm input[name="pe"]'), function (i) { i.checked = d.v === '1'; }); },
  selg: function (d) { var g = d.v.split(':'); Array.prototype.forEach.call(document.querySelectorAll('#frm input[name="' + g[0] + '"]'), function (i) { i.checked = g[1] === '1'; }); },
  'apri-gmail': function (d) { window.open('https://mail.google.com/mail/?view=cm&fs=1&to=' + encodeURIComponent(d.to || '') + '&su=' + encodeURIComponent(d.su) + '&body=' + encodeURIComponent(d.body), '_blank'); },
  'apri-posta': function (d) { location.href = 'mailto:' + (d.to || '') + '?subject=' + encodeURIComponent(d.su) + '&body=' + encodeURIComponent(d.body); },
  'pass-imposta': function () { passForm(false); },
  'pass-cambia': function () { passForm(true); },
  'pass-togli': function () {
    simpleForm('Togli la password', [{ k: 'old', label: 'Password attuale', req: true, type: 'password' }], {}, function (o) {
      passHash(o.old).then(function (h) { if (h !== delPass()) { toast('Password errata'); return; } try { localStorage.removeItem('piattaforma_delpass'); } catch (e) { } render(); toast('Password tolta'); });
    });
  },
  'scegli-cartella': function () {
    window.showDirectoryPicker({ mode: 'readwrite' }).then(function (h) {
      return mtx('readwrite', function (s) { return s.put(h, 'cartella'); }).then(function () { AUTO.handle = h; AUTO.name = h.name || 'cartella scelta'; AUTO.perm = 'granted'; autoRun(true); render(); });
    }).catch(function (e) { if (e && e.name !== 'AbortError') toast('Cartella non utilizzabile'); });
  },
  autorizza: function () { if (!AUTO.handle) return; AUTO.handle.requestPermission({ mode: 'readwrite' }).then(function (p) { AUTO.perm = p; render(); if (p === 'granted') autoRun(false); else toast('Permesso non concesso'); }).catch(function () { toast('Permesso non concesso'); }); },
  'auto-ora': function () { autoRun(true); },
  'auto-off': function () { mtx('readwrite', function (s) { return s.delete('cartella'); }).then(function () { AUTO = { handle: null, name: '', perm: '' }; render(); toast('Backup automatico disattivato'); }); },
  ics: ics, backup: backup, importa: importa,
  'salva-avviso': function () { var v = parseInt($('#avviso').value, 10); if (!(v > 0)) { toast('Inserisci un numero di giorni'); return; } db.settings.avviso = v; save(); toast('Salvato'); },
  'salva-ai': function () { var k = $('#apikey').value.trim(); try { if (k) localStorage.setItem(AKEY, k); else localStorage.removeItem(AKEY); } catch (e) { } db.settings.model = $('#model').value.trim() || MODEL_DEFAULT; save(); toast('Salvato'); },
  reset: function () {
    var sync = false; try { sync = localStorage.getItem('sync_on') === '1'; } catch (e) { }
    openModal('<h2>Cancella tutto</h2><p>Verranno eliminati tutti i documenti, i file e i dati ditta dell\'Archivio.' + (sync ? ' <b>La sincronizzazione è attiva: verranno cancellati anche online e su tutti gli altri dispositivi.</b>' : '') + ' Non si può annullare. Prima di procedere scarica un backup.</p>' +
      '<label>Per confermare scrivi CANCELLA<input id="rs-t" autocomplete="off"></label><div class="foot"><button class="btn sec2" data-act="chiudi">Annulla</button><button class="btn dng" id="rs-go">Cancella tutto</button></div>');
    $('#rs-go').addEventListener('click', function () {
      if ($('#rs-t').value.trim().toUpperCase() !== 'CANCELLA') { toast('Scrivi CANCELLA per confermare'); return; }
      closeModal();
      confirmBox('Ultima conferma: cancellare tutto l\'Archivio Ditta?', function () { var ids = db.docs.map(function (d) { return d.id; }); db = empty(); Promise.all(ids.map(function (i) { return fdel(i).catch(function () { }); })).then(function () { save(); toast('Dati cancellati'); }); }, 'Cancella tutto');
    });
  },
};
document.addEventListener('click', function (ev) {
  var t = ev.target.closest('[data-act]'); if (!t) { if (ev.target.id === 'modal' && !ev.target.querySelector('input,textarea,select')) closeModal(); return; }
  var a = ACT[t.getAttribute('data-act')]; if (!a) return;
  if (t.tagName !== 'INPUT') ev.preventDefault();
  a({ v: t.getAttribute('data-v'), id: t.getAttribute('data-id'), to: t.getAttribute('data-to'), su: t.getAttribute('data-su'), body: t.getAttribute('data-body') });
});
document.addEventListener('keydown', function (ev) { if (ev.key === 'Escape' && !$('#modal').hidden) closeModal(); });
document.addEventListener('change', function (ev) { if (ev.target.id === 'freq') { try { localStorage.setItem('archivio_auto_freq', ev.target.value); } catch (e) { } toast('Salvato'); } });
document.addEventListener('input', function (ev) {
  if (ev.target.id === 'q') { ui.q = ev.target.value; var pos = ev.target.selectionStart; render(); var q = $('#q'); if (q) { q.focus(); try { q.setSelectionRange(pos, pos); } catch (e) { } } }
});
/* trascina i file sulla pagina per caricarli */
(function () {
  var ov = document.createElement('div'); ov.className = 'dropov'; ov.hidden = true; ov.innerHTML = '<div><b>Rilascia i file per caricarli</b><span>Il programma li legge e prepara la scheda di ciascuno</span></div>'; document.body.appendChild(ov);
  var n = 0, hasFiles = function (e) { var t = e.dataTransfer && e.dataTransfer.types; return t && Array.prototype.indexOf.call(t, 'Files') >= 0; };
  var ok = function () { return !$('#modal').innerHTML; };
  var inForm = function () { return !$('#modal').hidden && $('#filebox') && ui.formCur; };
  var inScheda = function () { return !$('#modal').hidden && $('#modal [data-act="sostituisci"]'); };
  window.addEventListener('dragenter', function (e) { if (!hasFiles(e)) return; if (inForm() || inScheda()) { var sh = $('#modal .sheet'); if (sh) sh.classList.add('dropsheet'); return; } if (!ok()) return; e.preventDefault(); n++; ov.hidden = false; });
  window.addEventListener('dragover', function (e) { if (hasFiles(e)) e.preventDefault(); });
  window.addEventListener('dragleave', function (e) { if (!hasFiles(e)) return; n = Math.max(0, n - 1); if (!n) { ov.hidden = true; var sh2 = $('#modal .sheet'); if (sh2) sh2.classList.remove('dropsheet'); } });
  window.addEventListener('drop', function (e) {
    if (!hasFiles(e)) return; e.preventDefault(); n = 0; ov.hidden = true;
    var shd = $('#modal .sheet'); if (shd) shd.classList.remove('dropsheet');
    if (inForm()) { var f0 = e.dataTransfer.files[0]; if (f0) { ui.formCur.file = f0; $('#filebox').innerHTML = fileLine(ui.formCur); toast('File allegato: ' + f0.name); if (ui.leggiForm) ui.leggiForm(); } return; }
    if (inScheda()) {
      var bt = $('#modal [data-act="sostituisci"]'), dc = docById(bt.getAttribute('data-id')), f1 = e.dataTransfer.files[0]; if (!dc || !f1) return;
      fput(dc.id, f1).then(function () { dc.file = { name: f1.name, type: f1.type || 'application/octet-stream', size: f1.size }; save(); closeModal(); toast('File aggiornato'); }, function () { toast('Salvataggio file non riuscito'); });
      return;
    }
    if (!ok()) { toast('Chiudi la finestra aperta per caricare i file'); return; }
    var fl = Array.prototype.filter.call(e.dataTransfer.files, function (f) { return /^(application\/pdf|image\/)/.test(f.type) || /\.(pdf|jpe?g|png|heic|webp)$/i.test(f.name); });
    if (!fl.length) { toast('Trascina file PDF o immagini'); return; }
    if (ui.tab !== 'doc') { ui.tab = 'doc'; ui.catSel = null; }
    ui.soc = false; ui.catPre = ui.catSel || ''; startQueue(fl);
  });
})();
$('#pick').addEventListener('change', function (ev) { if (!ev.target.dataset.skip && ev.target.files.length && !$('#modal').innerHTML) startQueue(ev.target.files); });

/* ---------------------------------------------------------------- avvio */
try { ui.int = (new URLSearchParams(location.search).get('int') || '').trim(); } catch (e) { }
if (ui.int) ui.catPre = 'Idoneità sanitarie';
try { ui.tipoPre = (new URLSearchParams(location.search).get('tipo') || '').trim(); } catch (e) { }
load(); publish(); render(); autoInit();
if (ui.int && ui.tipoPre) setTimeout(function () { docForm(null, null, null); }, 250);
try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch (e) { }
if ('serviceWorker' in navigator && location.protocol.indexOf('http') === 0) navigator.serviceWorker.register('sw.js').catch(function () { });
})();
