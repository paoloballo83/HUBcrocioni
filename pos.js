/* Modulo POS: redazione del Piano Operativo di Sicurezza (classico, D.Lgs. 81/2008 All. XV p. 3.2) partendo dal PSC. */
(function () {
'use strict';
var KEY = 'pos_v1', AK = 'archivio_ditta_v1', PK = 'personale_v1';
var P = { cantieri: [], stili: [] }, ui = { v: 'lista', id: null, tab: 'psc', edit: false }, busy = '';
function $(s) { return document.querySelector(s); }
function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
function ld(k) { try { return JSON.parse(localStorage.getItem(k)) || {}; } catch (e) { return {}; } }
function load() { P = ld(KEY); try { P = JSON.parse(JSON.stringify(P).replace(/[\u0080-\u009f\uFFFD]/g, '')); } catch (e) { } P.cantieri = Array.isArray(P.cantieri) ? P.cantieri : []; P.stili = Array.isArray(P.stili) ? P.stili : []; }
function save() { localStorage.setItem(KEY, JSON.stringify(P)); }
var toastT;
function toast(m) { var t = $('#toast'); t.textContent = m; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(function () { t.hidden = true; }, 3200); }
function openModal(h) { var m = $('#modal'); m.innerHTML = '<div class="sheet" role="dialog" aria-modal="true">' + h + '</div>'; m.hidden = false; }
function closeModal() { var m = $('#modal'); m.hidden = true; m.innerHTML = ''; }
function pd(n) { return (n < 10 ? '0' : '') + n; }
function parse(s) { if (!s || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return null; var p = s.split('-'); return new Date(+p[0], +p[1] - 1, +p[2]); }
function fmt(s) { var d = parse(s); return d ? pd(d.getDate()) + '/' + pd(d.getMonth() + 1) + '/' + d.getFullYear() : (s || '—'); }
function giorni(s) { var d = parse(s), t = new Date(); t = new Date(t.getFullYear(), t.getMonth(), t.getDate()); return d ? Math.round((d - t) / 86400000) : null; }
function lines(t) { return String(t || '').split('\n').map(function (x) { return x.trim(); }).filter(Boolean); }
function cur() { return P.cantieri.filter(function (c) { return c.id === ui.id; })[0]; }
function toks(s) { return String(s || '').toLowerCase().replace(/[^a-zàèéìòù' ]/g, ' ').split(/\s+/).filter(Boolean); }

/* ---- file (IndexedDB condiviso con l'Archivio; i PDF del PSC restano su questo dispositivo) */
function idb() { return new Promise(function (ok, ko) { var r = indexedDB.open('archivio_ditta', 2); r.onupgradeneeded = function () { var n = r.result.objectStoreNames; if (!n.contains('files')) r.result.createObjectStore('files'); if (!n.contains('meta')) r.result.createObjectStore('meta'); }; r.onsuccess = function () { ok(r.result); }; r.onerror = function () { ko(r.error); }; }); }
function fput(id, b) { return idb().then(function (d) { return new Promise(function (ok, ko) { var t = d.transaction('files', 'readwrite'); t.objectStore('files').put(b, id); t.oncomplete = ok; t.onerror = function () { ko(t.error); }; }); }); }
function fget(id) { return idb().then(function (d) { return new Promise(function (ok, ko) { var q = d.transaction('files', 'readonly').objectStore('files').get(id); q.onsuccess = function () { ok(q.result || null); }; q.onerror = function () { ko(q.error); }; }); }); }
function fgetOn(id) { return (window.HubSync && HubSync.prendi) ? HubSync.prendi(id) : fget(id); }

/* ---- intelligenza artificiale */
function apiKey() { try { return localStorage.getItem('archivio_ditta_apikey') || ''; } catch (e) { return ''; } }
function modello() { var a = ld(AK); return (a.settings && a.settings.model) || 'claude-sonnet-5-5'; }
function b64(file) { return new Promise(function (ok, ko) { var r = new FileReader(); r.onload = function () { ok(String(r.result).split(',')[1]); }; r.onerror = function () { ko(new Error('File non leggibile')); }; r.readAsDataURL(file); }); }
function ai(content, max, tent) {
  var key = apiKey(); if (!key) return Promise.reject(new Error('Manca la chiave API: inseriscila in Archivio Ditta → Impostazioni.'));
  return fetch('https://api.anthropic.com/v1/messages', { method: 'POST', headers: { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' },
    body: JSON.stringify({ model: modello(), max_tokens: max || 4000, messages: [{ role: 'user', content: content }] }) })
    .then(function (r) { return r.json().then(function (j) {
      if ((r.status === 429 || r.status === 529) && !tent) return new Promise(function (ok) { setTimeout(ok, 6000); }).then(function () { return ai(content, max, 1); });
      if (!r.ok) throw new Error((j.error && j.error.message) || 'Errore ' + r.status);
      return (j.content || []).map(function (c) { return c.text || ''; }).join('');
    }); });
}
function aiJson(content, max) { return ai(content, max).then(function (t) { var m = t.match(/[\[{][\s\S]*[\]}]/); if (!m) throw new Error('Risposta non leggibile'); try { return JSON.parse(m[0]); } catch (e) { throw new Error('Risposta troppo lunga o incompleta: riprova'); } }); }
function docBlock(file, data) { return { type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: data } }; }

var PROMPT_PSC = 'Leggi questo PSC (Piano di Sicurezza e Coordinamento) di un cantiere edile italiano. Estrai i dati e rispondi SOLO con un oggetto JSON, senza altro testo, con questa struttura (stringa vuota o lista vuota se un dato non c\'è: NON inventare nulla, copia fedelmente nomi, numeri, date e importi):\n' +
  '{"opera":{"descrizione":"","indirizzo":"","committente":"","responsabile_lavori":"","csp":"","cse":"","direttore_lavori":"","impresa_affidataria":"","data_inizio":"AAAA-MM-GG","durata":"","importo_lavori":"","costi_sicurezza":"","max_lavoratori":""},' +
  '"imprese":["imprese e lavoratori autonomi previsti"],' +
  '"lavorazioni":[{"nome":"","fase":"","rischi":["..."],"misure":["misure e prescrizioni del PSC per questa lavorazione"],"dpi":["..."],"rif":"pagina o capitolo"}],' +
  '"apprestamenti":[{"nome":"ponteggi, recinzioni, baraccamenti, gru, opere provvisionali, impianti","note":"","rif":""}],' +
  '"prescrizioni":[{"testo":"prescrizione o procedura che le imprese esecutrici devono rispettare / che il POS deve recepire","rif":""}],' +
  '"interferenze":[{"testo":"","rif":""}],' +
  '"emergenze":{"pronto_soccorso":"","ospedale":"","vigili_fuoco":"","altri":"","procedure":""},' +
  '"organizzazione":{"accessi":"","recinzione":"","baraccamenti":"","servizi_igienici":"","viabilita":"","depositi":""},' +
  '"sostanze":["sostanze o prodotti pericolosi citati"],"rumore":"","orari":"","note":""}\n' +
  'Sii completo sulle lavorazioni e sulle prescrizioni (sono la base del POS) ma sintetico: ogni voce al massimo una o due frasi.';

function unisciPsc(parti) {
  var r = normPsc({});
  function prima(a, b) { return a || b || ''; }
  parti.forEach(function (j) {
    j = normPsc(j);
    Object.keys(r.opera).forEach(function (k) { r.opera[k] = prima(r.opera[k], j.opera[k]); });
    Object.keys(r.emergenze).forEach(function (k) { r.emergenze[k] = prima(r.emergenze[k], j.emergenze[k]); });
    Object.keys(r.organizzazione).forEach(function (k) { r.organizzazione[k] = prima(r.organizzazione[k], j.organizzazione[k]); });
    function agg(k, chiave) { j[k].forEach(function (x) { var v = (typeof x === 'string' ? x : x[chiave] || '').trim().toLowerCase(); if (!v) return; if (!r[k].some(function (y) { return (typeof y === 'string' ? y : y[chiave] || '').trim().toLowerCase() === v; })) r[k].push(x); }); }
    agg('imprese'); agg('sostanze'); agg('lavorazioni', 'nome'); agg('apprestamenti', 'nome'); agg('prescrizioni', 'testo'); agg('interferenze', 'testo');
    r.rumore = prima(r.rumore, j.rumore); r.orari = prima(r.orari, j.orari); r.note = prima(r.note, j.note);
  });
  return r;
}
/* Divide il PSC in blocchi di poche pagine (l'AI legge al massimo 100 pagine e richieste piccole per volta) */
function dividiPdf(file, per) {
  return file.arrayBuffer().then(function (ab) {
    return (window.PDFLib ? Promise.resolve() : loadScript('https://cdnjs.cloudflare.com/ajax/libs/pdf-lib/1.17.1/pdf-lib.min.js')).then(function () {
      return PDFLib.PDFDocument.load(ab, { ignoreEncryption: true });
    }).then(function (src) {
      var n = src.getPageCount(); if (n <= per && file.size < 12 * 1048576) return { n: n, parti: [file] };
      var out = [], seq = Promise.resolve();
      for (var i = 0; i < n; i += per) (function (i) {
        seq = seq.then(function () { return PDFLib.PDFDocument.create(); }).then(function (d) {
          var idx = []; for (var k = i; k < Math.min(n, i + per); k++) idx.push(k);
          return d.copyPages(src, idx).then(function (pp) { pp.forEach(function (p) { d.addPage(p); }); return d.save(); });
        }).then(function (bytes) { out.push(new Blob([bytes], { type: 'application/pdf' })); });
      })(i);
      return seq.then(function () { return { n: n, parti: out }; });
    });
  }).catch(function () { return { n: 0, parti: [file] }; });
}

/* ---- lettura PSC CerTus senza AI (gratis) ---- */
function estraiPagine(file) {
  return Promise.all([caricaPdfjs(), file.arrayBuffer()]).then(function (r) {
    return r[0].getDocument({ data: new Uint8Array(r[1]) }).promise.then(function (doc) {
      var out = [], seq = Promise.resolve();
      for (var n = 1; n <= doc.numPages; n++) (function (n) {
        seq = seq.then(function () { ui.prog = 'Leggo il PSC (gratis): pagina ' + n + ' di ' + doc.numPages + '…'; if (n % 10 === 1) render(); return doc.getPage(n); }).then(function (p) { return p.getTextContent(); }).then(function (tc) {
          out.push(tc.items.filter(function (i) { return i.str && i.str.trim(); }).map(function (i) { return { s: i.str, x: i.transform[4], y: i.transform[5], w: i.width }; }));
        });
      })(n);
      return seq.then(function () { return out; });
    });
  });
}
function pscDaCertus(a) {
  var lv = a.lavoro || {}, cm = a.committente || {}, rp = a.responsabili || {}, h = a.intestazione || {};
  var nm = function (o) { return o && o['Nome e Cognome'] ? o['Nome e Cognome'] : ''; };
  var e = normPsc({
    opera: { descrizione: lv.OGGETTO || h.oggetto || '', indirizzo: [lv.Indirizzo, lv['Città']].filter(Boolean).join(' ').replace(/,\s*$/, ''), committente: cm['Ragione sociale'] || h.committente || '', responsabile_lavori: nm(rp.rl), csp: nm(rp.csp), cse: nm(rp.cse), direttore_lavori: nm(rp.dl), data_inizio: lv['Data inizio lavori'] || '', durata: '', importo_lavori: lv['Importo presunto dei Lavori'] || '', impresa_affidataria: ((a.imprese || [])[0] || {})['Ragione sociale'] || '', costi_sicurezza: '', max_lavoratori: '' },
    imprese: (a.imprese || []).map(function (x) { return x['Ragione sociale'] || ''; }).filter(Boolean),
    lavorazioni: a.lavorazioni.map(function (l) { return { nome: l.nome.trim(), rif: l.pagina ? 'p. ' + l.pagina : '', fase: '', rischi: (l.rischiLav || []).concat(l.rischiMA ? String(l.rischiMA).split(/;\s*/) : []), misure: [], dpi: l.dpi ? [l.dpi] : [] }; })
  });
  e.certus = a;
  return e;
}
function leggiPscGratis(c, file) {
  ui.err = ''; busy = 'psc'; ui.prog = 'Preparo il PSC…'; render();
  fput('pos_psc_' + c.id, file).catch(function () { });
  return estraiPagine(file).then(function (pg) {
    var a = CertusBase.analizza(pg);
    if (!a.lavorazioni.length) throw new Error('0');
    var e = pscDaCertus(a); c.psc = { nome: file.name, letto: Date.now(), e: e, gratis: 1 };
    P.lib = P.lib || { attrezzi: {}, macchine: {}, rischi: {} };
    a.attrezzi.forEach(function (x) { P.lib.attrezzi[x.nome.toLowerCase()] = x; });
    a.macchine.forEach(function (x) { P.lib.macchine[x.nome.toLowerCase()] = x; });
    a.rischi.forEach(function (r) { P.lib.rischi[r.rischio.toLowerCase()] = r; });
    if (!c.nome && e.opera.descrizione) c.nome = (e.opera.indirizzo || e.opera.descrizione).slice(0, 60);
    save(); busy = ''; ui.tab = 'psc'; ui.edit = false; render(); toast('PSC letto gratis: ' + a.lavorazioni.length + ' lavorazioni. Controlla i dati');
  });
}
function leggiPsc(c, file) {
  return leggiPscGratis(c, file).catch(function () { return leggiPscAI(c, file); });
}
function leggiPscAI(c, file) {
  ui.err = ''; busy = 'psc'; ui.prog = 'Preparo il PSC…'; render();
  fput('pos_psc_' + c.id, file).catch(function () { });
  dividiPdf(file, 45).then(function (r) {
    var parti = r.parti, risultati = [], tot = parti.length, seq = Promise.resolve();
    if (parti.some(function (p) { return p.size > 24 * 1048576; })) throw new Error('Una parte del PSC supera 24 MB: comprimi il PDF (immagini troppo pesanti) e riprova');
    parti.forEach(function (p, i) {
      seq = seq.then(function () { ui.prog = 'Leggo il PSC: parte ' + (i + 1) + ' di ' + tot + (r.n ? ' (' + r.n + ' pagine)' : '') + '…'; render(); return b64(p); })
        .then(function (d) { var nota = tot > 1 ? '\nQuesta è la parte ' + (i + 1) + ' di ' + tot + ' del PSC: estrai solo ciò che trovi in queste pagine.' : ''; return aiJson([docBlock(p, d), { type: 'text', text: PROMPT_PSC + nota }], 9000); })
        .then(function (j) { risultati.push(j); });
    });
    return seq.then(function () { return risultati; });
  }).then(function (ris) {
    var e = ris.length > 1 ? unisciPsc(ris) : normPsc(ris[0]);
    c.psc = { nome: file.name, letto: Date.now(), e: e };
    if (!c.nome && e.opera.descrizione) c.nome = (e.opera.indirizzo || e.opera.descrizione).slice(0, 60);
    save(); busy = ''; ui.tab = 'psc'; ui.edit = false; render(); toast('PSC letto: controlla i dati e correggi se serve');
  }).catch(function (e) { busy = ''; ui.err = e.message || String(e); render(); });
}
function normPsc(j) {
  var e = j || {}; e.opera = e.opera || {}; ['descrizione', 'indirizzo', 'committente', 'responsabile_lavori', 'csp', 'cse', 'direttore_lavori', 'impresa_affidataria', 'data_inizio', 'durata', 'importo_lavori', 'costi_sicurezza', 'max_lavoratori'].forEach(function (k) { e.opera[k] = e.opera[k] || ''; });
  e.emergenze = e.emergenze || {}; ['pronto_soccorso', 'ospedale', 'vigili_fuoco', 'altri', 'procedure'].forEach(function (k) { e.emergenze[k] = e.emergenze[k] || ''; });
  e.organizzazione = e.organizzazione || {}; ['accessi', 'recinzione', 'baraccamenti', 'servizi_igienici', 'viabilita', 'depositi'].forEach(function (k) { e.organizzazione[k] = e.organizzazione[k] || ''; });
  ['imprese', 'lavorazioni', 'apprestamenti', 'prescrizioni', 'interferenze', 'sostanze'].forEach(function (k) { e[k] = Array.isArray(e[k]) ? e[k] : []; });
  e.lavorazioni.forEach(function (l) { ['rischi', 'misure', 'dpi'].forEach(function (k) { l[k] = Array.isArray(l[k]) ? l[k] : []; }); l.nome = l.nome || ''; l.rif = l.rif || ''; l.fase = l.fase || ''; });
  e.rumore = e.rumore || ''; e.orari = e.orari || ''; e.note = e.note || '';
  return e;
}

/* ---- stile dei POS già fatti */
function leggiStile(file) {
  busy = 'stile'; render();
  dividiPdf(file, 45).then(function (r) { return b64(r.parti[0]); }).then(function (d) { return ai([docBlock(file, d), { type: 'text', text: 'Questo è un POS (Piano Operativo di Sicurezza) già redatto dall\'impresa. Ricava una "traccia di stile" in italiano, in testo semplice (max 1500 parole), che serva a scrivere altri POS nello stesso modo: 1) ordine e titoli dei capitoli; 2) per ogni capitolo, come è scritto (tono, lunghezza, elenchi/tabelle) con 2-3 frasi tipo anonimizzate; 3) formule ricorrenti per misure di prevenzione, DPI, procedure; 4) come sono presentate le schede per lavorazione. NON riportare dati specifici di un cantiere (indirizzi, committenti, nomi di persone, importi).' }], 4500); })
    .then(function (t) { P.stili.push({ id: uid(), nome: file.name, testo: t.trim(), data: Date.now() }); save(); busy = ''; render(); toast('Stile salvato: lo userò nei prossimi POS'); })
    .catch(function (e) { busy = ''; render(); toast('Lettura non riuscita: ' + e.message); });
}
function stileTesto() { var t = P.stili.map(function (s) { return s.testo; }).join('\n---\n'); return t.length > 9000 ? t.slice(0, 9000) : t; }

/* ---- dati dalla piattaforma */
function arch() { var a = ld(AK); a.docs = Array.isArray(a.docs) ? a.docs : []; a.ditta = Array.isArray(a.ditta) ? a.ditta : []; return a; }
function pers() { var p = ld(PK); ['persone', 'autonomi', 'ditte'].forEach(function (k) { p[k] = Array.isArray(p[k]) ? p[k] : []; }); return p; }
function dittaVal(A, lab) { var l = lab.toLowerCase(), x = A.ditta.filter(function (d) { return String(d.label || '').toLowerCase().indexOf(l) === 0; })[0]; return x ? String(x.value || '') : ''; }
function impresaDa(A) {
  var lg = A.legali && A.legali.persone ? (A.legali.persone.filter(function (x) { return x.id === A.legali.sel; })[0] || A.legali.persone[0]) : null;
  return { ragione: dittaVal(A, 'Ragione sociale') || 'Edilizia Crocioni snc', sede: dittaVal(A, 'Sede legale'), piva: dittaVal(A, 'Partita IVA'), cf: dittaVal(A, 'Codice fiscale'), tel: dittaVal(A, 'Telefono'), email: dittaVal(A, 'E-mail'), pec: dittaVal(A, 'PEC'), inps: dittaVal(A, 'Posizione INPS'), inail: dittaVal(A, 'Posizione INAIL'), cassa: dittaVal(A, 'Cassa Edile'), ccnl: dittaVal(A, 'CCNL'), datore: lg ? lg.nome : dittaVal(A, 'Legale rappresentante') };
}
function docsDi(nome, A) { var t = toks(nome); if (!t.length) return []; return A.docs.filter(function (d) { var x = toks(d.intestatario); return x.length && t.every(function (w) { return x.indexOf(w) >= 0; }); }); }
function statoDoc(d) { var g = giorni(d.scadenza); return g === null ? 'senza' : g < 0 ? 'scaduto' : g <= 60 ? 'urgente' : 'valido'; }
function nuovoCantiere() {
  var A = arch();
  var c = { id: uid(), nome: '', creato: Date.now(), psc: null, impresa: impresaDa(A), ruoli: { datore: impresaDa(A).datore, rspp: '', rls: '', medico: '', dt: '', capocantiere: '', ps: '', antincendio: '' }, sq: { dip: [], aut: [], dit: [] }, mezzi: '', sostanze: '', rumore: '', turni: '', sez: {}, verifica: null };
  P.cantieri.unshift(c); save(); ui.id = c.id; ui.v = 'cant'; ui.tab = 'psc'; render();
}

/* ---- sezioni del POS (Allegato XV, punto 3.2.1) */
var SEZ = [
  { k: 'a', t: 'a) Dati identificativi dell\'impresa esecutrice', auto: 1 },
  { k: 'b', t: 'b) Mansioni in materia di sicurezza di ciascuna figura' },
  { k: 'c', t: 'c) Descrizione dell\'attività di cantiere, organizzazione e turni di lavoro' },
  { k: 'lav', t: 'Lavorazioni previste dal PSC e schede di rischio', auto: 1 },
  { k: 'em', t: 'Gestione delle emergenze e pronto soccorso (dal PSC)', auto: 1 },
  { k: 'd', t: 'd) Ponteggi, opere provvisionali, macchine e impianti utilizzati' },
  { k: 'e', t: 'e) Sostanze e preparati pericolosi' },
  { k: 'f', t: 'f) Esito della valutazione del rumore', auto: 1 },
  { k: 'g', t: 'g) Misure preventive e protettive integrative rispetto al PSC' },
  { k: 'h', t: 'h) Procedure complementari e di dettaglio richieste dal PSC' },
  { k: 'i', t: 'i) Dispositivi di protezione individuale' },
  { k: 'l', t: 'l) Documentazione su informazione e formazione dei lavoratori', auto: 1 }
];
function opzRuolo(r, nomi) {
  var cro = nomi.filter(function (n) { return /crocioni/i.test(n); });
  var ste = nomi.filter(function (n) { return /stefano/i.test(n) && /crocioni/i.test(n); });
  var bal = nomi.filter(function (n) { return /ballini/i.test(n); });
  function conFallback(a, f) { return a.length ? a : [f]; }
  if (r === 'datore') return conFallback(cro, 'Crocioni Alberto');
  if (r === 'dt') return conFallback(cro, 'Crocioni Alberto');
  if (r === 'rspp') return conFallback(ste, 'Crocioni Stefano');
  if (r === 'medico') return conFallback(nomi.filter(function (n) { return /paolon/i.test(n); }), 'Paoloni Elisabetta');
  if (r === 'rls') return conFallback(nomi.filter(function (n) { return /rls|territorial/i.test(n); }), 'RLS Territoriale (RLST)');
  if (r === 'ps' || r === 'antincendio') return ste.concat(bal).length ? ste.concat(bal) : ['Crocioni Stefano', 'Ballini Paolo'];
  return nomi;
}
function squadra(c) {
  var p = pers(), o = [];
  (p.persone || []).forEach(function (x) { if (c.sq.dip.indexOf(x.id) >= 0) o.push({ nome: x.nome, mansione: x.mansione || '', tipo: 'Dipendente' }); });
  (p.autonomi || []).forEach(function (x) { if (c.sq.aut.indexOf(x.id) >= 0) o.push({ nome: x.nome || x.ditta || '', mansione: x.mansione || x.attivita || '', tipo: 'Lavoratore autonomo' }); });
  (p.ditte || []).forEach(function (x) { if (c.sq.dit.indexOf(x.id) >= 0) o.push({ nome: x.ditta || x.nome || '', mansione: x.attivita || x.mansione || '', tipo: 'Ditta subaffidataria' }); });
  return o;
}
function ctxJson(c) {
  var e = c.psc ? c.psc.e : null;
  return JSON.stringify({ cantiere: e ? e.opera : {}, impresa: c.impresa, figure: c.ruoli, squadra: squadra(c), mezzi_indicati: lines(c.mezzi), sostanze_indicate: lines(c.sostanze), turni: c.turni || (e && e.orari) || '', organizzazione_cantiere: e ? e.organizzazione : {}, apprestamenti_psc: e ? e.apprestamenti : [], sostanze_psc: e ? e.sostanze : [] });
}
var REGOLE = 'Sei un tecnico della sicurezza nei cantieri edili italiani e scrivi una parte del Piano Operativo di Sicurezza (POS) di un\'impresa esecutrice, ai sensi del D.Lgs. 81/2008 e dell\'Allegato XV punto 3.2. REGOLE: 1) Il PSC è il documento guida: riporta fedelmente i suoi dati, lavorazioni, apprestamenti e prescrizioni, senza ometterne e senza contraddirli. 2) Non inventare nomi, numeri, date, marche o modelli: se un dato necessario manca scrivi [DA COMPLETARE: cosa serve]. 3) Distingui sempre ciò che viene dal PSC ("Dal PSC:") da ciò che aggiunge l\'impresa ("Misura integrativa dell\'impresa:"). 4) Testo italiano tecnico, in testo semplice senza markdown, senza simboli # o *; per gli elenchi usa righe che iniziano con "- ". 5) Rispondi solo con il testo della sezione, senza introduzioni.';
function promptSez(c, k, extra) {
  var e = c.psc ? c.psc.e : { lavorazioni: [], prescrizioni: [], interferenze: [], apprestamenti: [] };
  var stile = stileTesto(), base = REGOLE + (stile ? '\n\nTRACCIA DI STILE ricavata dai POS precedenti dell\'impresa (imita struttura e formule, non i dati):\n' + stile : '') + '\n\nDATI DEL CANTIERE E DELL\'IMPRESA (JSON):\n' + ctxJson(c) + '\n\n';
  var cmp = {
    b: 'SEZIONE b) Mansioni specifiche in materia di sicurezza svolte in cantiere da ciascuna figura nominata dall\'impresa (datore di lavoro, RSPP, RLS, medico competente, direttore tecnico di cantiere, capocantiere/preposto, addetti al primo soccorso, antincendio ed evacuazione). Per ogni figura indica il nominativo (dai dati) e i compiti, secondo gli obblighi del D.Lgs. 81/2008 (artt. 18, 19, 33, 25, 50). Aggiungi in coda gli obblighi dei lavoratori (art. 20).',
    c: 'SEZIONE c) Descrizione dell\'attività di cantiere, delle modalità organizzative e dei turni di lavoro: descrivi l\'opera, le lavorazioni che l\'impresa svolge (solo quelle del PSC che le competono, elencale tutte), la sequenza, l\'organizzazione (accessi, recinzione, baraccamenti, viabilità, depositi come da PSC), il numero di lavoratori e i turni. Includi un breve paragrafo sulle interferenze con altre imprese come previsto dal PSC.\nLAVORAZIONI DEL PSC: ' + JSON.stringify(e.lavorazioni.map(function (l) { return l.nome; })) + '\nINTERFERENZE DEL PSC: ' + JSON.stringify(e.interferenze),
    d: 'SEZIONE d) Elenco di ponteggi, ponti su ruote a torre e altre opere provvisionali di rilievo, macchine e impianti utilizzati in cantiere. Parti dagli apprestamenti del PSC e dai mezzi indicati dall\'impresa; per ogni voce riporta tipo, uso, e le verifiche/documenti richiesti (libretto, PiMUS, manutenzioni, verifiche periodiche, abilitazioni dell\'operatore) solo quando sono applicabili. Non inventare marche, matricole o modelli: usa [DA COMPLETARE].',
    e: 'SEZIONE e) Elenco delle sostanze e dei preparati pericolosi impiegati in cantiere, con indicazione che le schede di sicurezza (SDS) sono allegate. Usa le sostanze indicate dall\'impresa e quelle del PSC; per ogni sostanza i rischi principali e le precauzioni d\'uso. Se nessuna è indicata, proponi quelle tipiche delle lavorazioni del PSC (es. malte, additivi, disarmanti, vernici, carburanti) marcandole "[DA VERIFICARE: prodotto effettivo]".\nLAVORAZIONI: ' + JSON.stringify(e.lavorazioni.map(function (l) { return l.nome; })),
    h: 'SEZIONE h) Procedure complementari e di dettaglio richieste dal PSC. Per OGNI prescrizione del PSC elencata sotto, scrivi come l\'impresa la recepisce e la attua (chi, quando, come), partendo dal testo del PSC. Non saltarne nessuna.\nPRESCRIZIONI DEL PSC: ' + JSON.stringify(e.prescrizioni) + '\nINTERFERENZE: ' + JSON.stringify(e.interferenze),
    i: 'SEZIONE i) Elenco dei dispositivi di protezione individuale forniti ai lavoratori: per ogni mansione/lavorazione del PSC i DPI da usare (riporta quelli indicati nel PSC e aggiungi gli altri necessari, indicando la norma EN di riferimento solo se certa), con obbligo di consegna registrata e addestramento per i DPI di III categoria.\nLAVORAZIONI E DPI DEL PSC: ' + JSON.stringify(e.lavorazioni.map(function (l) { return { nome: l.nome, dpi: l.dpi }; })),
    g: 'SEZIONE g) Misure preventive e protettive integrative rispetto a quelle del PSC per i rischi delle lavorazioni dell\'impresa. Per OGNI lavorazione elencata sotto scrivi una scheda con: titolo, "Rischi:" (quelli del PSC più eventuali altri), "Dal PSC:" (le misure del PSC, riportate fedelmente), "Misura integrativa dell\'impresa:" (misure aggiuntive concrete: attrezzature, procedure, formazione), "DPI:". Non saltare nessuna lavorazione.\nLAVORAZIONI: ' + JSON.stringify(extra || e.lavorazioni)
  };
  if (e.certus) {
    var rs = (e.certus.rischi || []).map(function (r) { return r.rischio; });
    var ma = {}; (e.certus.lavorazioni || []).forEach(function (l) { (l.macchineAttrezzi || []).forEach(function (m) { ma[m] = 1; }); });
    var doc = (e.certus.capitoli || []).filter(function (x) { return /DOCUMENTAZIONE|ORGANIZZAZIONE DEL CANTIERE/.test(x.titolo); }).map(function (x) { return x.titolo + ': ' + x.paragrafi.join(' '); });
    cmp.d = 'SEZIONE d) Elenco di ponteggi, opere provvisionali, macchine e attrezzature del cantiere. REGOLA ASSOLUTA: usa SOLO l\'elenco e i documenti del PSC qui sotto; non aggiungere norme, articoli, misure o verifiche tue. FORMATO COMPATTO, massimo 55 righe in tutto, testo semplice. 1) Una sola volta all\'inizio, i documenti che il PSC richiede in cantiere (riassunti in massimo 8 righe, presi dal testo del PSC). 2) Poi tre gruppi: OPERE PROVVISIONALI, MACCHINE, ATTREZZATURE E UTENSILI. In ogni gruppo UNA RIGA per voce, nel formato: NOME - dati: [DA COMPLETARE: marca, modello, matricola]. Solo per ponteggio metallico fisso, apparecchi di sollevamento e compressore aggiungi sulla stessa riga il documento specifico richiesto dal PSC. NON scrivere paragrafi, misure integrative né verifiche per ogni voce. ELENCO DAL PSC: ' + JSON.stringify(Object.keys(ma).sort()) + '. DOCUMENTI E ORGANIZZAZIONE DAL PSC: ' + JSON.stringify(doc);
    cmp.h = 'SEZIONE h) Procedure complementari e di dettaglio richieste dal PSC. Il PSC (Allegato XV, punto 3.2.1) prevede in capitoli separati la documentazione, l\'organizzazione del cantiere e il coordinamento. Scrivi in modo sintetico (max 25 righe) le procedure operative dell\'impresa su: accesso e vigilanza del cantiere, coordinamento con CSE e altre imprese, gestione delle interferenze, controlli periodici (ponteggio, scavi, impianto elettrico), gestione dei rifiuti e delle macerie. Usa le prescrizioni del PSC solo se presenti nei dati; non inventare.\nPRESCRIZIONI DEL PSC: ' + JSON.stringify(e.prescrizioni) + '\nORGANIZZAZIONE DEL CANTIERE (dal PSC): ' + JSON.stringify((e.certus.capitoli || []).filter(function (x) { return /ORGANIZZAZIONE DEL CANTIERE/.test(x.titolo); }).map(function (x) { return x.paragrafi; }));
    cmp.i = 'SEZIONE i) Dispositivi di protezione individuale forniti ai lavoratori. NON elencarli per lavorazione (sono già nelle schede delle lavorazioni). Scrivi un elenco unico per tipo di DPI (casco, calzature di sicurezza, guanti, occhiali, otoprotettori, imbracatura anticaduta, indumenti alta visibilità, protezione vie respiratorie, ecc.): per ciascuno a quali lavorazioni si applica in generale, la norma EN solo se certa, e le regole di consegna registrata e addestramento (obbligatorio per i DPI di III categoria). Massimo 30 righe.';
    var cp = function (re) { return (e.certus.capitoli || []).filter(function (x) { return re.test(x.titolo); }).map(function (x) { return x.titolo + ': ' + x.paragrafi.join(' ').slice(0, 1800); }); };
    var imp = (e.certus.imprese || []).map(function (x) { return { ruolo: x['Impresa'], ragione: x['Ragione sociale'], datore: x['Datore di lavoro'], lavori: x['Tipologia Lavori'] }; });
    var SOLO = ' REGOLA ASSOLUTA: usa ESCLUSIVAMENTE i dati del PSC riportati qui sotto. Non aggiungere informazioni da altre fonti e non inventare. Se un dato richiesto non è nel PSC scrivi [DA COMPLETARE: dato non presente nel PSC]. Rispondi con SOLO il testo della sezione, max 30 righe.';
    cmp.b = 'SEZIONE b) Mansioni in materia di sicurezza svolte in cantiere dalle figure dell\'impresa (datore di lavoro, RSPP, RLS, medico competente, direttore tecnico, capocantiere/preposto, addetti primo soccorso e antincendio).' + SOLO + ' I nominativi sono nel JSON dei dati; i compiti di ogni figura sono quelli di legge (D.Lgs. 81/2008 artt. 18, 19, 20, 25, 33, 50) e vanno scritti in modo sintetico. Aggiungi le figure del PSC e le imprese presenti.\nORGANIGRAMMA E IMPRESE DAL PSC: ' + JSON.stringify(imp) + ' (L\'organigramma del PSC è un disegno: usa solo questo elenco di imprese, non cercare altro).';
    cmp.c = 'SEZIONE c) Descrizione dell\'attività di cantiere, modalità organizzative e turni.' + SOLO + ' Struttura: opera e contesto; lavorazioni (elencale TUTTE, nell\'ordine del PSC); organizzazione del cantiere; imprese presenti e interferenze; turni (usa il campo turni dei dati, altrimenti [DA COMPLETARE]).\nDAL PSC: ' + JSON.stringify(cp(/DESCRIZIONE|AREA|CARATTERISTICHE|FATTORI|RISCHI CHE LE LAV|ORGANIZZAZIONE DEL|SEGNALETICA/)) + '\nLAVORAZIONI DEL PSC: ' + JSON.stringify(e.certus.lavorazioni.map(function (l) { return l.nome; })) + '\nIMPRESE: ' + JSON.stringify(imp);
    var chim = rs.filter(function (r) { return /chimic|polver|amiant|fum|gas|vapor|sostanz|inalaz|cancerog|biolog/i.test(r); });
    cmp.e = 'SEZIONE e) Sostanze e preparati pericolosi impiegati in cantiere.' + SOLO + ' Il PSC non contiene un elenco di prodotti: elenca solo le sostanze/agenti nominati nei rischi o nelle lavorazioni del PSC sotto; per ognuno indica rischio e precauzioni dal PSC. Per i prodotti effettivi (malte, additivi, vernici...) scrivi [DA COMPLETARE: prodotto effettivo e scheda SDS]. Termina con la frase che le SDS sono allegate al POS.\nRISCHI DEL PSC CHIMICI/AGENTI: ' + JSON.stringify(chim) + '\nTUTTI I RISCHI DEL PSC: ' + JSON.stringify(rs) + '\nLAVORAZIONI: ' + JSON.stringify(e.certus.lavorazioni.map(function (l) { return l.nome; }));
    cmp.g = 'SEZIONE g) Misure preventive e protettive integrative dell\'impresa rispetto a quelle del PSC. NON scrivere una scheda per ogni lavorazione (le schede delle lavorazioni, con rischi e misure del PSC, sono già nel POS in un capitolo a parte). Scrivi invece UN paragrafo breve per ciascuno di questi rischi del PSC, con le misure integrative concrete dell\'impresa (attrezzature, procedure, formazione, vigilanza) e i DPI: ' + JSON.stringify(rs) + '. Massimo 5-6 righe per rischio. Non ripetere il testo del PSC.';
  }
  return base + cmp[k];
}
function autoTesto(c, k) {
  var im = c.impresa, r = c.ruoli, e = c.psc ? c.psc.e : null, o = e ? e.opera : {}, t = [];
  function riga(l, v) { return l + ': ' + (v ? v : '[DA COMPLETARE]'); }
  if (k === 'a') {
    t.push('IMPRESA ESECUTRICE'); t.push(riga('Ragione sociale', im.ragione)); t.push(riga('Datore di lavoro', r.datore)); t.push(riga('Sede legale', im.sede)); t.push(riga('Partita IVA', im.piva)); t.push(riga('Codice fiscale', im.cf)); t.push(riga('Telefono', im.tel));
    if (im.pec) t.push('PEC: ' + im.pec); if (im.inps) t.push('Posizione INPS: ' + im.inps); if (im.inail) t.push('Posizione INAIL: ' + im.inail); if (im.cassa) t.push('Cassa Edile: ' + im.cassa); if (im.ccnl) t.push('CCNL applicato: ' + im.ccnl);
    t.push(''); t.push('CANTIERE (dal PSC)'); t.push(riga('Opera', o.descrizione)); t.push(riga('Indirizzo', o.indirizzo)); t.push(riga('Committente', o.committente)); t.push(riga('Responsabile dei lavori', o.responsabile_lavori)); t.push(riga('Coordinatore per la progettazione (CSP)', o.csp)); t.push(riga('Coordinatore per l\'esecuzione (CSE)', o.cse)); t.push(riga('Direttore dei lavori', o.direttore_lavori)); t.push(riga('Impresa affidataria', o.impresa_affidataria)); t.push(riga('Inizio lavori', o.data_inizio ? fmt(o.data_inizio) : '')); t.push(riga('Durata prevista', o.durata));
    t.push(''); t.push('FIGURE DELLA SICUREZZA');
    t.push(riga('Responsabile del servizio di prevenzione e protezione (RSPP)', r.rspp)); t.push(riga('Rappresentante dei lavoratori per la sicurezza (RLS)', r.rls)); t.push(riga('Medico competente', r.medico)); t.push(riga('Direttore tecnico di cantiere', r.dt)); t.push(riga('Capocantiere / preposto', r.capocantiere)); t.push(riga('Addetti al primo soccorso', r.ps)); t.push(riga('Addetti antincendio ed evacuazione', r.antincendio));
    var sq = squadra(c); t.push(''); t.push('LAVORATORI IMPIEGATI IN CANTIERE (' + sq.length + ')'); sq.forEach(function (s) { t.push('- ' + s.nome + (s.mansione ? ' – ' + s.mansione : '') + ' (' + s.tipo + ')'); }); if (!sq.length) t.push('[DA COMPLETARE: selezionare i lavoratori nel passo Squadra]');
  } else if (k === 'lav') {
    var L = e ? e.lavorazioni : [];
    if (!L.length) t.push('[DA COMPLETARE: nessuna lavorazione letta dal PSC. Controlla i dati del PSC (passo 1) e aggiungi le lavorazioni]');
    L.forEach(function (l, i) { t.push((i + 1) + '. ' + l.nome.toUpperCase() + (l.rif ? '  (PSC ' + l.rif + ')' : '')); if (l.rischi.length) { t.push('Rischi:'); l.rischi.forEach(function (x) { t.push('- ' + x); }); } if (l.misure.length) { t.push('Dal PSC:'); l.misure.forEach(function (x) { t.push('- ' + x); }); } if (l.dpi.length) { t.push('DPI:'); l.dpi.forEach(function (x) { t.push('- ' + x); }); } t.push(''); });
  } else if (k === 'em' && e) {
    var m = e.emergenze; t.push(riga('Pronto soccorso', m.pronto_soccorso)); t.push(riga('Ospedale più vicino', m.ospedale)); t.push(riga('Vigili del fuoco', m.vigili_fuoco)); if (m.altri) t.push('Altri numeri utili: ' + m.altri); if (m.procedure) { t.push(''); t.push(m.procedure); }
    t.push(''); t.push('Addetti al primo soccorso: ' + (r.ps || '[DA COMPLETARE]')); t.push('Addetti antincendio ed evacuazione: ' + (r.antincendio || '[DA COMPLETARE]'));
  } else if (k === 'f') { t.push(c.rumore ? c.rumore : (e && e.rumore ? 'Dal PSC: ' + e.rumore + '\n' : '') + '[DA COMPLETARE: esito della valutazione del rumore per le mansioni del cantiere (LEX,8h) con riferimento al documento di valutazione dei rischi dell\'impresa]'); }
  else if (k === 'l') {
    var A = arch(), sq2 = squadra(c); t.push('Ai lavoratori è stata fornita informazione e formazione ai sensi degli artt. 36 e 37 del D.Lgs. 81/2008. Gli attestati sono allegati al POS dopo la scheda di ciascun lavoratore. Elenco documenti in archivio:'); t.push('');
    sq2.forEach(function (s) { var d = docsDi(s.nome, A); t.push(s.nome + ':'); if (!d.length) t.push('  [DA COMPLETARE: nessun attestato in archivio]'); d.forEach(function (x) { t.push('  - ' + (x.tipo || x.titolo || 'Documento') + (x.scadenza ? ' – scadenza ' + fmt(x.scadenza) + (statoDoc(x) === 'scaduto' ? ' (SCADUTO)' : '') : '')); }); });
  }
  return t.join('\n');
}
function generaSez(c, k) {
  var s = SEZ.filter(function (x) { return x.k === k; })[0];
  if (s.auto) { c.sez[k] = autoTesto(c, k); save(); return Promise.resolve(); }
  if (!c.psc) return Promise.reject(new Error('Carica prima il PSC'));
  if (k === 'g') {
    var L = c.psc.e.lavorazioni, parti = [], i; for (i = 0; i < L.length; i += 4) parti.push(L.slice(i, i + 4)); if (!parti.length) parti.push([]);
    var out = []; return parti.reduce(function (p, ch) { return p.then(function () { return ai([{ type: 'text', text: promptSez(c, 'g', ch) }], 6000).then(function (t) { out.push(t.trim()); }); }); }, Promise.resolve()).then(function () { c.sez.g = out.join('\n\n'); save(); });
  }
  return ai([{ type: 'text', text: promptSez(c, k) }], 5000).then(function (t) { c.sez[k] = t.trim(); save(); });
}
function generaTutto(c) {
  if (!c.psc) { toast('Carica prima il PSC'); return; }
  busy = 'gen'; var n = 0;
  SEZ.reduce(function (p, s) { return p.then(function () { busy = 'gen:' + s.t; render(); return generaSez(c, s.k); }); }, Promise.resolve())
    .then(function () { busy = ''; ui.tab = 'pos'; render(); toast('POS redatto: rivedi ogni sezione'); })
    .catch(function (e) { busy = ''; render(); toast('Interrotto: ' + e.message); });
}

/* ---- controlli */
var REQ = [
  ['a.1', 'Datore di lavoro e dati dell\'impresa', function (c) { return !!c.ruoli.datore && !!c.impresa.sede; }],
  ['a.2', 'Attività specifica e lavorazioni svolte', function (c) { return !!(c.sez.c || '').trim(); }],
  ['a.3', 'Addetti pronto soccorso, antincendio, evacuazione e RLS', function (c) { return !!(c.ruoli.ps && c.ruoli.antincendio && c.ruoli.rls); }],
  ['a.4', 'Medico competente', function (c) { return !!c.ruoli.medico; }],
  ['a.5', 'RSPP', function (c) { return !!c.ruoli.rspp; }],
  ['a.6', 'Direttore tecnico di cantiere e capocantiere', function (c) { return !!(c.ruoli.dt && c.ruoli.capocantiere); }],
  ['a.7', 'Numero e qualifiche dei lavoratori', function (c) { return squadra(c).length > 0; }],
  ['b', 'Mansioni in materia di sicurezza di ogni figura', function (c) { return !!(c.sez.b || '').trim(); }],
  ['c', 'Descrizione attività, organizzazione e turni', function (c) { return !!(c.sez.c || '').trim(); }],
  ['d', 'Ponteggi, opere provvisionali, macchine e impianti', function (c) { return !!(c.sez.d || '').trim(); }],
  ['e', 'Sostanze e preparati pericolosi', function (c) { return !!(c.sez.e || '').trim(); }],
  ['f', 'Valutazione del rumore', function (c) { return !!(c.rumore || '').trim(); }],
  ['g', 'Misure preventive e protettive integrative', function (c) { return !!(c.sez.g || '').trim(); }],
  ['h', 'Procedure complementari richieste dal PSC', function (c) { return !!(c.sez.h || '').trim(); }],
  ['i', 'Elenco dei DPI', function (c) { return !!(c.sez.i || '').trim(); }],
  ['l', 'Documentazione formazione e informazione', function (c) { return !!(c.sez.l || '').trim(); }]
];
function daCompletare(c) { var n = 0; Object.keys(c.sez).forEach(function (k) { n += (String(c.sez[k]).match(/\[DA (COMPLETARE|VERIFICARE)/g) || []).length; }); return n; }
function sig(s) { return toks(s).filter(function (w) { return w.length > 3; }); }
function coerenzaLocale(c) {
  if (!c.psc) return [];
  var testo = Object.keys(c.sez).map(function (k) { return c.sez[k]; }).join(' ').toLowerCase(), e = c.psc.e, mancano = [];
  function cerca(tipo, nome) { var w = sig(nome); if (!w.length) return; var tr = w.filter(function (x) { return testo.indexOf(x.slice(0, Math.max(4, x.length - 2))) >= 0; }).length; if (tr / w.length < 0.6) mancano.push({ tipo: tipo, nome: nome }); }
  e.lavorazioni.forEach(function (l) { cerca('Lavorazione', l.nome); });
  e.apprestamenti.forEach(function (a) { cerca('Apprestamento', a.nome); });
  e.prescrizioni.forEach(function (p) { cerca('Prescrizione', p.testo.slice(0, 90)); });
  return mancano;
}
function verificaAI(c) {
  busy = 'ver'; render();
  var testo = SEZ.map(function (s) { return s.t + '\n' + (c.sez[s.k] || '(vuota)'); }).join('\n\n');
  ai([{ type: 'text', text: 'Confronta il POS con il PSC del cantiere. PSC (JSON): ' + JSON.stringify(c.psc.e) + '\n\nPOS:\n' + testo + '\n\nRispondi SOLO con un array JSON di anomalie: [{"gravita":"alta|media|bassa","punto":"lavorazione/prescrizione/dato","problema":"cosa manca o contraddice il PSC","correzione":"cosa scrivere"}]. Controlla: lavorazioni del PSC non trattate, prescrizioni non recepite, apprestamenti non elencati, dati del cantiere diversi (committente, coordinatori, indirizzo, date), numeri di emergenza, contraddizioni. Se è tutto coerente rispondi [].' }], 6000)
    .then(function (t) { var m = t.match(/\[[\s\S]*\]/); c.verifica = { data: Date.now(), voci: m ? JSON.parse(m[0]) : [] }; save(); busy = ''; render(); })
    .catch(function (e) { busy = ''; render(); toast('Verifica non riuscita: ' + e.message); });
}

/* ---- interfaccia */
function campo(lab, p, v, o) { o = o || {}; return '<label>' + esc(lab) + (o.area ? '<textarea ' + (o.cls ? 'class="' + o.cls + '" ' : '') + 'data-p="' + p + '" rows="' + (o.rows || 3) + '">' + esc(v) + '</textarea>' : '<input data-p="' + p + '" value="' + esc(v) + '"' + (o.list ? ' list="' + o.list + '"' : '') + (o.type ? ' type="' + o.type + '"' : '') + '>') + '</label>'; }
function getp(c, p) { return p.split('.').reduce(function (a, k) { return a == null ? '' : a[k]; }, c); }
function setp(c, p, v) { var a = p.split('.'), o = c; for (var i = 0; i < a.length - 1; i++) { o[a[i]] = o[a[i]] || {}; o = o[a[i]]; } o[a[a.length - 1]] = v; }
function carico(txt) { return '<div class="p-box"><div class="p-load">' + esc(txt) + '</div><p class="muted" style="margin:8px 0 0">Può richiedere uno o due minuti: non chiudere la pagina.</p></div>'; }
function render() {
  var m = $('#main'); var c = ui.v === 'cant' ? cur() : null; if (ui.v === 'cant' && !c) { ui.v = 'lista'; }
  m.innerHTML = ui.v === 'lista' ? vLista() : vCant(c); window.scrollTo(0, 0);
}
function vLista() {
  var h = '<div class="p-hero"><h1>Piano Operativo <span>di Sicurezza</span></h1><p>Carica il PSC del cantiere: il POS viene redatto seguendolo fedelmente e controllato punto per punto sull\'Allegato XV del D.Lgs. 81/2008.</p><button class="btn" data-act="nuovo">+ Nuovo POS</button></div>';
  h += '<h2 class="p-sec">Come si usa</h2><div class="p-box"><ol style="margin:0;padding-left:20px;line-height:1.6">'
    + '<li><b>Prima di iniziare</b>: nell\'Archivio Ditta i dati dell\'impresa; in Personale i lavoratori con gli attestati.</li>'
    + '<li><b>Nuovo POS</b>: premi «+ Nuovo POS».</li>'
    + '<li><b>Passo 1 – PSC</b>: trascina il PSC (PDF fatto con CerTus). Si legge <b>gratis e senza intelligenza artificiale</b>: cantiere, committente, figure, lavorazioni, rischi, schede attrezzi e macchine. Controlla i dati e correggi se serve.</li>'
    + '<li><b>Passo 2 – Impresa e squadra</b>: scegli le figure (RSPP, RLS, medico…) e i lavoratori che vanno in cantiere.</li>'
    + '<li><b>Passo 3 – Redazione</b>: i testi che non stanno nel PSC (mansioni, attività, ponteggi, sostanze, misure, procedure, DPI) li scrivi <b>gratis</b> col tuo Progetto Claude, una sezione alla volta: «Copia richiesta per il Progetto» → incolla nel Progetto «POS Cantiere» → copia la risposta → incollala nella casella della sezione. Il pulsante «Redigi tutto» usa invece il credito API. Ogni sezione si corregge a mano.</li>'
    + '<li><b>Passo 4 – Controlli e PDF</b>: verifica i requisiti dell\'Allegato XV e scarica il PDF (anche con gli attestati allegati).</li>'
    + '<li><b>Schede attrezzi e macchine</b>: si raccolgono da sole da ogni PSC caricato e restano sempre le stesse.</li>'
    + '<li><b>Eliminare</b>: ogni PSC e ogni POS si può cancellare (con conferma).</li></ol>'
    + '<p class="muted" style="margin:10px 0 0">Se la pagina non mostra le novità: chiudi e riapri l\'app due volte, oppure usa una finestra in incognito.</p></div>';
  h += '<h2 class="p-sec">I tuoi POS</h2>';
  h += P.cantieri.length ? P.cantieri.map(function (c) {
    var n = REQ.filter(function (r) { return r[2](c); }).length;
    return '<a class="p-cant" data-act="apri" data-id="' + c.id + '"><div><b>' + esc(c.nome || 'Cantiere senza nome') + '</b><small>' + (c.psc ? 'PSC: ' + esc(c.psc.nome) : 'PSC non ancora caricato') + '</small></div><div class="pg">' + n + '/' + REQ.length + '<br>requisiti</div></a>';
  }).join('') : '<div class="empty"><h3>Nessun POS</h3>Premi «Nuovo POS» e carica il PSC.</div>';
  h += '<h2 class="p-sec" style="margin-top:22px">Esempi di POS già fatti (stile)</h2><div class="p-box"><p class="muted" style="margin-top:0">Carica i POS che hai già redatto: ne ricavo lo stile (capitoli e frasi) e lo uso nei prossimi. Si salva solo il riassunto di stile, non il PDF.</p>';
  h += P.stili.map(function (s) { return '<div class="p-row"><span>' + esc(s.nome) + '</span><span class="g"><button class="btn sm dng" data-act="delstile" data-id="' + s.id + '">Elimina</button></span></div>'; }).join('');
  h += busy === 'stile' ? '<div class="p-load" style="margin-top:10px">Leggo il POS di esempio…</div>' : '<div class="p-drop" data-drop="stile" style="margin-top:10px"><b>Trascina qui un tuo POS (PDF)</b>oppure tocca per sceglierlo</div>';
  return h + '</div><input type="file" id="fstile" accept="application/pdf" hidden>';
}
function vCant(c) {
  var passi = [['psc', 'Cantiere e PSC', !!c.psc], ['sq', 'Impresa e squadra', squadra(c).length > 0], ['pos', 'Redazione POS', !!(c.sez.c || c.sez.g)], ['ctl', 'Controlli e PDF', false]];
  var h = '<div class="dhead" style="align-items:center"><a class="back" data-act="lista" aria-label="Indietro"><svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg></a><h1 style="flex:1">' + esc(c.nome || 'Nuovo cantiere') + '</h1><button class="btn sm dng" data-act="delcant">Elimina</button></div>';
  h += '<label>Nome del cantiere (come lo chiami tu)<input data-p="nome" value="' + esc(c.nome) + '"></label>';
  h += '<div class="p-steps">' + passi.map(function (s, i) { return '<button data-act="tab" data-v="' + s[0] + '" class="' + (ui.tab === s[0] ? 'on' : (s[2] ? 'ok' : '')) + '"><b>' + (s[2] && ui.tab !== s[0] ? '✓' : i + 1) + '</b>' + s[1] + '</button>'; }).join('') + '</div>';
  if (busy && busy.indexOf('gen') === 0) h += carico('Redigo: ' + (busy.slice(4) || '…'));
  else if (busy === 'ver') h += carico('Confronto il POS con il PSC…');
  else h += ui.tab === 'psc' ? tPsc(c) : ui.tab === 'sq' ? tSq(c) : ui.tab === 'pos' ? tPos(c) : tCtl(c);
  return h + '<input type="file" id="fpsc" accept="application/pdf" hidden>';
}
function dl(l, v) { return v ? '<dt>' + esc(l) + '</dt><dd>' + esc(v) + '</dd>' : '<dt>' + esc(l) + '</dt><dd class="p-wa">non trovato</dd>'; }
function tPsc(c) {
  if (busy === 'psc') return carico(ui.prog || 'Leggo il PSC…');
  if (!c.psc) return (ui.err ? '<div class="p-box" style="border-color:#7f1d1d"><h3 class="p-ko">Lettura non riuscita</h3><p style="margin:0">' + esc(ui.err) + '</p><p class="muted" style="margin:8px 0 0">Riprova: i blocchi già letti vengono rifatti da capo.</p></div>' : '') + '<div class="p-drop" data-drop="psc"><b>Trascina qui il PSC (PDF)</b>oppure tocca per sceglierlo · anche PSC lunghi (letto a blocchi)</div><div class="p-box" style="margin-top:12px"><h3>Senza credito API (gratis)</h3><p class="muted" style="margin-top:0">Fai leggere il PSC a Claude in chat e incolla qui il risultato.</p><div class="p-bar"><button class="btn sec2" data-act="copiaprompt">1. Copia istruzioni</button><button class="btn sec2" data-act="incolla">2. Incolla dati</button></div></div><p class="muted">Il PDF resta solo su questo dispositivo; si sincronizzano i dati estratti. Il PSC è il documento guida: tutto il POS parte da qui.</p>';
  if (ui.edit) return formPsc(c);
  var e = c.psc.e, o = e.opera;
  var h = '<div class="p-box"><h3>Dati del cantiere letti dal PSC</h3><dl class="p-k">' + dl('Opera', o.descrizione) + dl('Indirizzo', o.indirizzo) + dl('Committente', o.committente) + dl('Resp. lavori', o.responsabile_lavori) + dl('CSP', o.csp) + dl('CSE', o.cse) + dl('Dir. lavori', o.direttore_lavori) + dl('Impresa affidataria', o.impresa_affidataria) + dl('Inizio', o.data_inizio ? fmt(o.data_inizio) : '') + dl('Durata', o.durata) + dl('Importo lavori', o.importo_lavori) + dl('Costi sicurezza', o.costi_sicurezza) + dl('Max lavoratori', o.max_lavoratori) + '</dl></div>';
  h += '<div class="p-box"><h3>Cosa il POS dovrà recepire</h3><div class="p-row"><span>Lavorazioni</span><span class="g"><b>' + e.lavorazioni.length + '</b></span></div><div class="p-row"><span>Apprestamenti e opere provvisionali</span><span class="g"><b>' + e.apprestamenti.length + '</b></span></div><div class="p-row"><span>Prescrizioni per le imprese</span><span class="g"><b>' + e.prescrizioni.length + '</b></span></div><div class="p-row"><span>Interferenze</span><span class="g"><b>' + e.interferenze.length + '</b></span></div>' +
    (e.lavorazioni.length ? '<p class="muted" style="margin:10px 0 0">' + e.lavorazioni.slice(0, 12).map(function (l) { return esc(l.nome); }).join(' · ') + (e.lavorazioni.length > 12 ? ' …' : '') + '</p>' : '') + '</div>';
  h += '<div class="p-bar"><button class="btn" data-act="editpsc">Controlla e correggi i dati</button><button class="btn sec2" data-act="repsc">Sostituisci PSC</button><button class="btn dng" data-act="delpsc">Elimina PSC</button><button class="btn sec2" data-act="tab" data-v="sq">Avanti: squadra →</button></div><p class="muted">Letto da «' + esc(c.psc.nome) + '». Se un dato è sbagliato o manca, correggilo: il POS userà i dati corretti.</p>';
  return h;
}
function formPsc(c) {
  var e = c.psc.e, o = e.opera, h = '<form id="fpscf"><div class="p-box"><h3>Cantiere</h3><div class="p-grid">';
  [['descrizione', 'Opera'], ['indirizzo', 'Indirizzo'], ['committente', 'Committente'], ['responsabile_lavori', 'Responsabile dei lavori'], ['csp', 'Coordinatore progettazione (CSP)'], ['cse', 'Coordinatore esecuzione (CSE)'], ['direttore_lavori', 'Direttore dei lavori'], ['impresa_affidataria', 'Impresa affidataria'], ['data_inizio', 'Inizio lavori'], ['durata', 'Durata'], ['importo_lavori', 'Importo lavori'], ['costi_sicurezza', 'Costi della sicurezza'], ['max_lavoratori', 'Max lavoratori presenti']].forEach(function (f) { h += '<label>' + f[1] + '<input name="o.' + f[0] + '"' + (f[0] === 'data_inizio' ? ' type="date"' : '') + ' value="' + esc(o[f[0]]) + '"></label>'; });
  h += '</div></div><div class="p-box"><h3>Emergenze</h3><div class="p-grid">';
  [['pronto_soccorso', 'Pronto soccorso'], ['ospedale', 'Ospedale'], ['vigili_fuoco', 'Vigili del fuoco'], ['altri', 'Altri numeri']].forEach(function (f) { h += '<label>' + f[1] + '<input name="m.' + f[0] + '" value="' + esc(e.emergenze[f[0]]) + '"></label>'; });
  h += '</div><label>Procedure di emergenza<textarea name="m.procedure" rows="3">' + esc(e.emergenze.procedure) + '</textarea></label></div><div class="p-box"><h3>Organizzazione del cantiere</h3><div class="p-grid">';
  [['accessi', 'Accessi'], ['recinzione', 'Recinzione'], ['baraccamenti', 'Baraccamenti'], ['servizi_igienici', 'Servizi igienici'], ['viabilita', 'Viabilità'], ['depositi', 'Depositi']].forEach(function (f) { h += '<label>' + f[1] + '<input name="g.' + f[0] + '" value="' + esc(e.organizzazione[f[0]]) + '"></label>'; });
  h += '</div></div><div class="p-box"><h3>Elenchi (una voce per riga)</h3>' +
    '<label>Imprese e autonomi previsti<textarea name="imprese" rows="3">' + esc(e.imprese.join('\n')) + '</textarea></label>' +
    '<label>Apprestamenti e opere provvisionali (nome | note | riferimento)<textarea name="apprestamenti" rows="5">' + esc(e.apprestamenti.map(function (a) { return [a.nome, a.note, a.rif].join(' | '); }).join('\n')) + '</textarea></label>' +
    '<label>Prescrizioni del PSC (testo | riferimento)<textarea name="prescrizioni" rows="6">' + esc(e.prescrizioni.map(function (a) { return [a.testo, a.rif].join(' | '); }).join('\n')) + '</textarea></label>' +
    '<label>Interferenze (testo | riferimento)<textarea name="interferenze" rows="3">' + esc(e.interferenze.map(function (a) { return [a.testo, a.rif].join(' | '); }).join('\n')) + '</textarea></label>' +
    '<label>Sostanze pericolose citate<textarea name="sostanze" rows="2">' + esc(e.sostanze.join('\n')) + '</textarea></label>' +
    '<label>Orari / turni<input name="orari" value="' + esc(e.orari) + '"></label><label>Rumore (se indicato)<input name="rumore" value="' + esc(e.rumore) + '"></label><label>Note<textarea name="note" rows="2">' + esc(e.note) + '</textarea></label></div>';
  h += '<div class="p-box"><h3>Lavorazioni (' + e.lavorazioni.length + ')</h3>' + e.lavorazioni.map(function (l, i) {
    return '<div class="p-lav" data-i="' + i + '"><div class="p-grid"><label>Lavorazione<input name="l.nome" value="' + esc(l.nome) + '"></label><label>Rif. PSC<input name="l.rif" value="' + esc(l.rif) + '"></label></div>' +
      '<label>Rischi<textarea name="l.rischi" rows="2">' + esc(l.rischi.join('\n')) + '</textarea></label><label>Misure del PSC<textarea name="l.misure" rows="3">' + esc(l.misure.join('\n')) + '</textarea></label><label>DPI<textarea name="l.dpi" rows="2">' + esc(l.dpi.join('\n')) + '</textarea></label><button type="button" class="btn sm dng" data-act="dellav" data-i="' + i + '">Elimina lavorazione</button></div>';
  }).join('') + '<button type="button" class="btn sm sec2" data-act="addlav">+ Aggiungi lavorazione</button></div>';
  return h + '<div class="p-bar"><button type="submit" class="btn">Salva correzioni</button><button type="button" class="btn sec2" data-act="annpsc">Annulla</button></div></form>';
}
function leggiForm(c) {
  var f = $('#fpscf'), e = c.psc.e, v = function (n) { return f.elements[n] ? f.elements[n].value.trim() : ''; };
  Object.keys(e.opera).forEach(function (k) { e.opera[k] = v('o.' + k); }); Object.keys(e.emergenze).forEach(function (k) { e.emergenze[k] = v('m.' + k); }); Object.keys(e.organizzazione).forEach(function (k) { e.organizzazione[k] = v('g.' + k); });
  e.imprese = lines(v('imprese')); e.sostanze = lines(v('sostanze')); e.orari = v('orari'); e.rumore = v('rumore'); e.note = v('note');
  function pair(t, n, ks) { return lines(t).map(function (r) { var p = r.split('|').map(function (x) { return x.trim(); }), o = {}; ks.forEach(function (k, i) { o[k] = p[i] || ''; }); return o; }); }
  e.apprestamenti = pair(v('apprestamenti'), 0, ['nome', 'note', 'rif']); e.prescrizioni = pair(v('prescrizioni'), 0, ['testo', 'rif']); e.interferenze = pair(v('interferenze'), 0, ['testo', 'rif']);
  e.lavorazioni = Array.prototype.map.call(document.querySelectorAll('.p-lav'), function (b) { var q = function (n) { return b.querySelector('[name="' + n + '"]').value; }; return { nome: q('l.nome').trim(), fase: '', rif: q('l.rif').trim(), rischi: lines(q('l.rischi')), misure: lines(q('l.misure')), dpi: lines(q('l.dpi')) }; }).filter(function (l) { return l.nome; });
}
function tSq(c) {
  var p = pers(), A = arch(), h = '', nomi = (p.persone || []).map(function (x) { return x.nome; }); ((A.legali && A.legali.persone) || []).forEach(function (x) { if (x.nome && nomi.indexOf(x.nome) < 0) nomi.push(x.nome); });
  h += '<div class="p-box"><h3>Impresa esecutrice</h3><p class="muted" style="margin-top:0">Presi da Archivio Ditta; correggili se serve.</p><div class="p-grid">' + [['ragione', 'Ragione sociale'], ['sede', 'Sede legale'], ['piva', 'Partita IVA'], ['cf', 'Codice fiscale'], ['tel', 'Telefono'], ['pec', 'PEC'], ['inps', 'Posizione INPS'], ['inail', 'Posizione INAIL'], ['cassa', 'Cassa Edile'], ['ccnl', 'CCNL']].map(function (f) { return campo(f[1], 'impresa.' + f[0], c.impresa[f[0]]); }).join('') + '</div><button class="btn sm sec2" data-act="rileggi">Rileggi da Archivio Ditta</button></div>';
  h += '<datalist id="nomi">' + nomi.map(function (n) { return '<option value="' + esc(n) + '">'; }).join('') + '</datalist>';
  h += '<div class="p-box"><h3>Figure della sicurezza</h3><div class="p-grid">' + [['datore', 'Datore di lavoro'], ['rspp', 'RSPP'], ['rls', 'RLS'], ['medico', 'Medico competente'], ['dt', 'Direttore tecnico di cantiere'], ['capocantiere', 'Capocantiere / preposto'], ['ps', 'Addetti primo soccorso'], ['antincendio', 'Addetti antincendio ed evacuazione']].map(function (f) { var op = opzRuolo(f[0], nomi), sel = String(c.ruoli[f[0]] || '').split(/\s*,\s*/); return '<div class="p-fig"><b>' + f[1] + '</b> <span class="muted">(puoi spuntarne più di uno)</span><div class="p-chk">' + op.map(function (n) { return '<label class="ck"><input type="checkbox" data-ck="ruoli.' + f[0] + '" value="' + esc(n) + '"' + (sel.indexOf(n) >= 0 ? ' checked' : '') + '> ' + esc(n) + '</label>'; }).join('') + '</div><input data-p="ruoli.' + f[0] + '" placeholder="oppure scrivi i nomi, separati da virgola" value="' + esc(c.ruoli[f[0]]) + '"></div>'; }).join('') + '</div></div>';
  function lista(t, arr, k, nm) { return '<div class="p-box"><h3>' + t + '</h3>' + (arr.length ? '<div class="p-chk">' + arr.map(function (x) { return '<label><input type="checkbox" data-sq="' + k + '" value="' + esc(x.id) + '"' + (c.sq[k].indexOf(x.id) >= 0 ? ' checked' : '') + '>' + esc(nm(x)) + '</label>'; }).join('') + '</div>' : '<p class="muted" style="margin:0">Nessuno in Personale.</p>') + '</div>'; }
  h += lista('Dipendenti presenti in questo cantiere', p.persone, 'dip', function (x) { return x.nome + (x.mansione ? ' – ' + x.mansione : ''); });
  h += lista('Lavoratori autonomi', p.autonomi, 'aut', function (x) { return x.nome || x.ditta; });
  h += lista('Ditte esterne subaffidatarie', p.ditte, 'dit', function (x) { return x.ditta || x.nome; });
  h += '<div class="p-box"><h3>Mezzi, sostanze, rumore, turni</h3>' + campo('Ponteggi, macchine, attrezzature e impianti che usi (uno per riga)', 'mezzi', c.mezzi, { area: 1, rows: 4 }) + campo('Sostanze e prodotti pericolosi (uno per riga)', 'sostanze', c.sostanze, { area: 1, rows: 3 }) + campo('Esito valutazione rumore (testo da inserire nel POS)', 'rumore', c.rumore, { area: 1, rows: 3 }) + campo('Turni di lavoro', 'turni', c.turni || (c.psc ? c.psc.e.orari : '')) + '</div>';
  var sq = squadra(c); if (sq.length) { h += '<div class="p-box"><h3>Controllo attestati della squadra</h3>' + sq.map(function (s) { var d = docsDi(s.nome, A), sc = d.filter(function (x) { return statoDoc(x) === 'scaduto'; }).length, ur = d.filter(function (x) { return statoDoc(x) === 'urgente'; }).length, idn = d.some(function (x) { return /idoneit/i.test((x.tipo || '') + (x.categoria || '')); }); return '<div class="p-row"><span>' + esc(s.nome) + '</span><span class="g">' + (!d.length ? '<span class="p-ko">nessun attestato</span>' : (sc ? '<span class="p-ko">' + sc + ' scaduti</span> ' : '') + (ur ? '<span class="p-wa">' + ur + ' in scadenza</span> ' : '') + (!idn ? '<span class="p-ko">manca idoneità</span>' : (!sc && !ur ? '<span class="p-ok">in regola</span>' : ''))) + '</span></div>'; }).join('') + '</div>'; }
  return h + '<div class="p-bar"><button class="btn" data-act="tab" data-v="pos">Avanti: redazione →</button></div>';
}
function tPos(c) {
  var h = '<div class="p-box"><h3>Scrivi con il tuo Progetto Claude (gratis)</h3><p class="muted" style="margin-top:0">Consigliato: usa il pulsante «Copia richiesta per il Progetto» in ogni sezione qui sotto, una alla volta (la risposta non si taglia). In alternativa, tutte insieme: «1 · Copia richiesta», poi «3 · Incolla testi».</p><div class="p-bar"><button class="btn" data-act="copiarichiesta">1 · Copia richiesta</button><button class="btn sec2" data-act="incollatesti">3 · Incolla testi</button></div></div>' + (c.psc && !c.psc.e.lavorazioni.length ? '<div class="p-box" style="border-color:#7a5a22"><b class="p-wa">Nel PSC non risulta nessuna lavorazione.</b><p style="margin:6px 0 0">Il POS parte dalle lavorazioni del PSC: vai al passo 1, «Controlla e correggi i dati», e aggiungile (o rileggi il PSC).</p></div>' : '') + '<div class="p-bar"><button class="btn" data-act="gentutto">Redigi tutto il POS</button><button class="btn sec2" data-act="tab" data-v="ctl">Vai ai controlli →</button></div><p class="muted">Ogni sezione si può correggere a mano o rigenerare. Dove manca un dato trovi [DA COMPLETARE].</p>';
  SEZ.forEach(function (s) { h += '<div class="p-box"><h3>' + esc(s.t) + '</h3><textarea class="p-t" data-p="sez.' + s.k + '" placeholder="(vuota)">' + esc(c.sez[s.k] || '') + '</textarea><div class="p-bar"><button class="btn sm" style="background:#e8a317;color:#1a1200;border-color:#e8a317;font-weight:700" data-act="leggi" data-k="' + s.k + '">&#x26F6; Apri a tutto schermo</button><button class="btn sm sec2" data-act="gen" data-k="' + s.k + '">' + (c.sez[s.k] ? (s.auto ? 'Aggiorna' : 'Rigenera') : (s.auto ? 'Compila' : 'Redigi')) + '</button>' + (s.auto ? '' : '<button class="btn sm" data-act="copiasez" data-k="' + s.k + '">Copia richiesta per il Progetto</button>') + '</div>' + (s.auto ? '' : '<p class="muted" style="margin:6px 0 0">Incolla la risposta del Progetto nella casella qui sopra.</p>') + '</div>'; });
  return h;
}
function tCtl(c) {
  var h = '<div class="p-box"><h3>Contenuti minimi — Allegato XV p. 3.2.1</h3>' + REQ.map(function (r) { var ok = r[2](c); return '<div class="p-row"><span class="' + (ok ? 'p-ok' : 'p-ko') + '">' + (ok ? '✓' : '✕') + '</span><span>' + esc(r[1]) + '</span><span class="g muted">' + r[0] + '</span></div>'; }).join('') + '<p class="muted" style="margin:10px 0 0">Segnalazioni [DA COMPLETARE] ancora nel testo: <b class="' + (daCompletare(c) ? 'p-wa' : 'p-ok') + '">' + daCompletare(c) + '</b></p></div>';
  var m = coerenzaLocale(c);
  h += '<div class="p-box"><h3>Coerenza con il PSC (controllo rapido)</h3>' + (!c.psc ? '<p class="muted" style="margin:0">Carica il PSC.</p>' : m.length ? '<p class="p-ko" style="margin-top:0">Nel POS non trovo:</p>' + m.map(function (x) { return '<div class="p-row"><span class="p-ko">✕</span><span>' + esc(x.nome) + '</span><span class="g muted">' + x.tipo + '</span></div>'; }).join('') : '<p class="p-ok" style="margin:0">Tutte le lavorazioni, gli apprestamenti e le prescrizioni del PSC compaiono nel POS.</p>') + '<div class="p-bar"><button class="btn sm sec2" data-act="ver"' + (c.psc ? '' : ' disabled') + '>Verifica approfondita con AI</button></div>';
  if (c.verifica) h += '<p class="muted">Verifica del ' + new Date(c.verifica.data).toLocaleString('it-IT') + '</p>' + (c.verifica.voci.length ? c.verifica.voci.map(function (v) { return '<div class="p-row" style="align-items:flex-start"><span class="' + (v.gravita === 'alta' ? 'p-ko' : 'p-wa') + '">' + esc(v.gravita || '') + '</span><span><b>' + esc(v.punto) + '</b><br>' + esc(v.problema) + (v.correzione ? '<br><span class="muted">→ ' + esc(v.correzione) + '</span>' : '') + '</span></div>'; }).join('') : '<p class="p-ok">Nessuna anomalia trovata.</p>');
  h += '</div><div class="p-box"><h3>Scarica</h3><div class="p-bar"><button class="btn" data-act="pdf">PDF del POS</button><button class="btn sec2" data-act="pdfall">PDF con attestati allegati</button></div><p class="muted" style="margin:0">Con gli attestati: dopo il POS, per ogni lavoratore, una pagina di separazione e i suoi documenti.</p></div>';
  return h;
}

/* ---- PDF */
function loadScript(src) { return new Promise(function (ok, ko) { var s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = function () { ko(new Error('Rete non disponibile')); }; document.head.appendChild(s); }); }
function jsPdf() { return window.jspdf ? Promise.resolve() : loadScript('https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js'); }
function pdfLib() { return window.PDFLib ? Promise.resolve() : loadScript('https://cdnjs.cloudflare.com/ajax/libs/pdf-lib/1.17.1/pdf-lib.min.js'); }
function logoBianco() { return fetch('logo.png').then(function (r) { return r.blob(); }).then(function (b) { return new Promise(function (ok) { var im = new Image(), u = URL.createObjectURL(b); im.onload = function () { var cv = document.createElement('canvas'); cv.width = im.width; cv.height = im.height; var x = cv.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, cv.width, cv.height); x.drawImage(im, 0, 0); var d = x.getImageData(0, 0, cv.width, cv.height), q = d.data, i, m; for (i = 0; i < q.length; i += 4) { m = Math.min(q[i], q[i + 1], q[i + 2]); q[i + 3] = Math.max(0, Math.min(255, (255 - m) * 1.15)); q[i] = q[i + 1] = q[i + 2] = 255; } x.putImageData(d, 0, 0); ok({ d: cv.toDataURL('image/png'), w: cv.width, h: cv.height }); URL.revokeObjectURL(u); }; im.onerror = function () { ok(null); }; im.src = u; }); }).catch(function () { return null; }); }
function logoData() { return fetch('logo.png').then(function (r) { return r.blob(); }).then(function (b) { return new Promise(function (ok) { var im = new Image(), u = URL.createObjectURL(b); im.onload = function () { var cv = document.createElement('canvas'), k = Math.min(1, 300 / im.width); cv.width = im.width * k; cv.height = im.height * k; var x = cv.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, cv.width, cv.height); x.drawImage(im, 0, 0, cv.width, cv.height); ok({ d: cv.toDataURL('image/jpeg', .8), w: cv.width, h: cv.height }); URL.revokeObjectURL(u); }; im.onerror = function () { ok(null); }; im.src = u; }); }).catch(function () { return null; }); }
/* ---- PDF in stile CerTus (usa solo le lavorazioni del PSC) ---- */
function creaPdfCertus(c) {
  return Promise.all([jsPdf(), logoBianco()]).then(function (rr) {
    var LG = rr[1];
    var a = c.psc.e.certus, o = c.psc.e.opera, im = c.impresa, R = c.ruoli || {}, lib = P.lib || { attrezzi: {}, macchine: {}, rischi: {} };
    var doc = new window.jspdf.jsPDF({ unit: 'mm', format: 'a4', compress: true }), L = 18, W = 174, y = 22, indice = [];
    var titolo = (o.descrizione || c.nome || '').replace(/\s+/g, ' ').trim();
    var K = function (s) { return String(s || '').toLowerCase().replace(/\s+/g, ' ').trim(); };
    function np() { doc.addPage(); y = 22; }
    function tx(t, sz, st, ind, col, al) { doc.setFont('helvetica', st || 'normal'); doc.setFontSize(sz); doc.setTextColor.apply(doc, col || [0, 0, 0]); doc.splitTextToSize(String(t || ''), W - (ind || 0)).forEach(function (l) { if (y > 270) np(); doc.text(l, L + (ind || 0), y, al ? { align: al } : undefined); y += sz * 0.42 + 1.2; }); }
    function sp(n) { y += n; }
    function ensure(h) { if (y + h > 270) np(); }
    function barra(t, fill, ink, sz) { ensure(14); doc.setFillColor.apply(doc, fill); doc.rect(L, y - 5.5, W, 8, 'F'); doc.setFont('helvetica', 'bold'); doc.setFontSize(sz || 13); doc.setTextColor.apply(doc, ink); doc.text(doc.splitTextToSize(t, W - 4)[0], L + 2, y); y += 8; doc.setTextColor(0); }
    var NAVY = [18, 38, 76], AMB = [232, 163, 23], GRIGIO = [243, 245, 250], nCap = 0;
    function cap(t, voce) { if (y > 30) sp(4); ensure(30); var num = ''; if (voce !== false) { indice.push([t, doc.getNumberOfPages()]); nCap++; num = String(nCap); } doc.setFillColor.apply(doc, NAVY); doc.rect(L, y - 7, W, 11, 'F'); doc.setFillColor.apply(doc, AMB); doc.rect(L, y - 7, 3, 11, 'F'); doc.setFont('helvetica', 'bold'); var tt = (num ? num + '   ' : '') + t.toUpperCase(), fs = num ? 13 : 14; doc.setFontSize(fs); while (fs > 8 && doc.getTextWidth(tt) > W - 12) { fs -= 0.5; doc.setFontSize(fs); } doc.setTextColor(255, 255, 255); doc.text(tt, L + 7, y + 0.5); doc.setTextColor(0); y += 13; }
    function kvRow(r) { if (!r[1]) return; var vs = doc.splitTextToSize(String(r[1]), W - 62), h = vs.length * 4.6 + 3; ensure(h + 2); kvN = (typeof kvN === 'number' ? kvN : 0) + 1; doc.setFillColor.apply(doc, kvN % 2 ? GRIGIO : [255, 255, 255]); doc.rect(L, y - 4.2, W, h, 'F'); doc.setDrawColor(210, 215, 228); doc.setLineWidth(0.2); doc.line(L, y - 4.2 + h, L + W, y - 4.2 + h); doc.setFont('helvetica', 'bold'); doc.setFontSize(9); doc.setTextColor.apply(doc, NAVY); doc.text(String(r[0]), L + 2, y); doc.setFont('helvetica', 'normal'); doc.setFontSize(10); doc.setTextColor(0); doc.text(vs, L + 58, y); y += h; }
    var kvN = 0;
    function lab(t) { sp(1); tx(t, 10.5, 'bold', 0, NAVY); kvN = 0; }
    function lista(arr, n) { arr.forEach(function (x, i) { tx((n ? (i + 1) + ')  ' : '•  ') + x, 10, 'normal', 4); }); }
    function sott(t) { ensure(14); sp(2); doc.setFillColor(255, 243, 214); doc.rect(L, y - 5, W, 8, 'F'); doc.setFillColor.apply(doc, AMB); doc.rect(L, y - 5, 2, 8, 'F'); doc.setFont('helvetica', 'bold'); doc.setFontSize(10.5); doc.setTextColor.apply(doc, NAVY); doc.text(doc.splitTextToSize(t, W - 8)[0], L + 5, y); doc.setTextColor(0); y += 8; }
    // copertina
    doc.setFillColor.apply(doc, NAVY); doc.rect(0, 0, 210, 118, 'F'); doc.setFillColor.apply(doc, AMB); doc.rect(0, 118, 210, 3, 'F');
    if (LG) { var lh = 54, lw = lh * LG.w / LG.h; doc.addImage(LG.d, 'PNG', L + W - lw, 16, lw, lh); }
    var comune = ((a.intestazione.cantiere || '').match(/,\s*([^()]+)\(/) || [0, 'Macerata'])[1].trim();
    doc.setFont('helvetica', 'normal'); doc.setFontSize(10); doc.setTextColor(200, 210, 235); doc.text(('Comune di ' + comune).toUpperCase(), L, 26);
    doc.setFont('helvetica', 'bold'); doc.setFontSize(34); doc.setTextColor(255, 255, 255); doc.text('PIANO OPERATIVO', L, 62); doc.text('DI SICUREZZA', L, 77);
    doc.setFillColor.apply(doc, AMB); doc.rect(L, 85, 28, 1.6, 'F');
    doc.setFont('helvetica', 'normal'); doc.setFontSize(9.5); doc.setTextColor(200, 210, 235); doc.text('Allegato XV, art. 89 e art. 96 del D.Lgs. 9 aprile 2008, n. 81 e s.m.i.', L, 96); doc.text('D.Lgs. 3 agosto 2009, n. 106', L, 101);
    var yy = 138;
    [['OGGETTO', titolo], ['COMMITTENTE', o.committente], ['CANTIERE', a.intestazione.cantiere || o.indirizzo], ['IMPRESA ESECUTRICE', im.ragione + (im.datore ? ' - Datore di lavoro: ' + im.datore : '')]].forEach(function (r) { if (!r[1]) return; var ls = doc.splitTextToSize(String(r[1]), 140), h = ls.length * 5 + 9; doc.setFillColor.apply(doc, GRIGIO); doc.rect(L, yy - 5, W, h, 'F'); doc.setFillColor.apply(doc, AMB); doc.rect(L, yy - 5, 2.2, h, 'F'); doc.setFont('helvetica', 'bold'); doc.setFontSize(7.5); doc.setTextColor.apply(doc, NAVY); doc.text(r[0], L + 6, yy); doc.setFont('helvetica', 'normal'); doc.setFontSize(10.5); doc.setTextColor(0); doc.text(ls, L + 6, yy + 5.5); yy += h + 4; });
    doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.setTextColor(90); doc.text('Data: ' + fmt(new Date().toISOString().slice(0, 10)), L, yy + 4);
    doc.setDrawColor(150); doc.setLineWidth(0.3); doc.line(L, 243, L + 70, 243); doc.line(L + 104, 243, L + W, 243); doc.setFontSize(8.5); doc.setTextColor(60); doc.text("L'Impresa (timbro e firma)", L, 248); doc.text('Il Coordinatore per la sicurezza - per presa visione', L + 104, 248); doc.setFontSize(8); doc.text(String(o.cse || ''), L + 104, 253);
    doc.setFillColor.apply(doc, NAVY); doc.rect(0, 267, 210, 30, 'F'); doc.setFont('helvetica', 'bold'); doc.setFontSize(10); doc.setTextColor(255, 255, 255); doc.text(String(im.ragione || '').toUpperCase().slice(0, 70), L, 275); doc.setFont('helvetica', 'normal'); doc.setFontSize(8); doc.setTextColor(200, 210, 235); doc.text([im.sede, 'P.IVA ' + im.piva + (im.tel ? '  -  Tel. ' + im.tel : ''), [im.email, im.pec].filter(Boolean).join('  -  ')].filter(Boolean), L, 280);
    doc.setTextColor(0);
    np(); var pagIndice = doc.getNumberOfPages();
    np();
    // 1 lavoro / committente / responsabili
    cap('Dati generali del cantiere');
    lab('Lavoro'); [['Natura dell\'opera', a.lavoro['Natura dell\'Opera']], ['Oggetto', titolo], ['Titolo abilitativo', a.lavoro['Titolo abilitativo']], ['Importo dei lavori', a.lavoro['Importo presunto dei Lavori']], ['Numero imprese', a.lavoro['Numero imprese in cantiere']], ['Lavoratori autonomi', a.lavoro['Numero di lavoratori autonomi']], ['Entità presunta', a.lavoro['Entità presunta del lavoro']], ['Inizio lavori', a.lavoro['Data inizio lavori']], ['Indirizzo cantiere', o.indirizzo]].forEach(kvRow);
    sp(2); lab('Committente'); Object.keys(a.committente).forEach(function (k) { if (a.committente[k] && !/^DATI|^nella/.test(k)) kvRow([k, a.committente[k]]); });
    sp(2); lab('Responsabili'); var RL = { progettista: 'Progettista', dl: 'Direttore dei lavori', rl: 'Responsabile dei lavori', csp: 'Coordinatore per la progettazione', cse: 'Coordinatore per l\'esecuzione' };
    Object.keys(RL).forEach(function (k) { var r = a.responsabili[k]; if (!r) return; tx(RL[k] + ': ' + (r['Nome e Cognome'] || '') + (r.Qualifica ? ' (' + r.Qualifica + ')' : ''), 10, 'bold', 4); ['Indirizzo', 'Telefono / Fax', 'Indirizzo e-mail'].forEach(function (f) { if (r[f]) tx(f + ': ' + r[f], 9.5, 'normal', 8); }); });
    sp(4); cap('Dati identificativi dell\'impresa esecutrice');
    [['Ragione sociale', im.ragione], ['Sede legale', im.sede], ['Partita IVA', im.piva], ['Codice fiscale', im.cf], ['Telefono', im.tel], ['E-mail', im.email], ['PEC', im.pec], ['Posizione INPS', im.inps], ['Posizione INAIL', im.inail], ['Cassa Edile', im.cassa], ['CCNL', im.ccnl], ['Datore di lavoro', im.datore]].forEach(kvRow);
    sp(2); lab('Figure della sicurezza dell\'impresa'); [['Datore di lavoro', R.datore], ['RSPP', R.rspp], ['RLS', R.rls], ['Medico competente', R.medico], ['Direttore tecnico', R.dt], ['Capocantiere / preposto', R.capocantiere], ['Addetto primo soccorso', R.ps], ['Addetto antincendio', R.antincendio]].forEach(kvRow);
    sp(3); lab('Lavoratori presenti in cantiere'); squadra(c).forEach(function (s) { kvRow([s.nome, s.tipo + (s.mansione ? ' - ' + s.mansione : '')]); });
    if (c.sez.b) { np(); cap('Specifiche mansioni inerenti la sicurezza'); tx('(punto 3.2.1, lettera b, Allegato XV del D.Lgs. 81/2008 e s.m.i.)', 9, 'italic', 0); sp(2); String(c.sez.b).split('\n').forEach(function (l) { if (!l.trim()) sp(1.5); else tx(l.replace(/^- /, '•  '), 10, /^[A-ZÀ-Ú][^.]{3,60}:$/.test(l) ? 'bold' : 'normal'); }); }
    if (c.sez.c) { np(); cap('Descrizione dell\'attività di cantiere, organizzazione e turni'); String(c.sez.c).split('\n').forEach(function (l) { if (!l.trim()) sp(1.5); else tx(l.replace(/^- /, '•  '), 10); }); }
    var IM = (a.imprese || []).filter(function (x) { return x['Ragione sociale'] && !/crocioni/i.test(x['Ragione sociale']); });
    if (IM.length) { sp(3); cap('Imprese e lavoratori autonomi presenti in cantiere'); IM.forEach(function (x) { sott(x['Ragione sociale'] + (x.Impresa ? ' - ' + x.Impresa : '')); kvN = 0; ['Datore di lavoro', 'Indirizzo', 'Città', 'Telefono', 'Indirizzo e-mail', 'Partita IVA', 'Tipologia Lavori', 'Importo Lavori da eseguire'].forEach(function (f) { if (x[f]) kvRow([f, x[f]]); }); sp(1.5); }); }
    (a.capitoli || []).forEach(function (cp) {
      if (!cp.paragrafi.length || /^ORGANIGRAMMA/.test(cp.titolo)) return; np(); cap(cp.titolo.charAt(0) + cp.titolo.slice(1).toLowerCase());
      cp.paragrafi.forEach(function (p) { var b = /^[A-ZÀ-Ú][^.:]{1,50}(:\s|\s(?=[A-Z]))/.test(p) && p.length < 60; tx(p.replace(/^- /, '•  '), 10, b ? 'bold' : 'normal'); });
    });
    // elenco lavorazioni
    np(); cap('Elenco delle lavorazioni'); a.lavorazioni.forEach(function (l, i) { tx((i + 1) + ')  ' + l.nome.trim(), 10.5, 'normal', 2); });
    // schede lavorazione
    np(); cap('Schede delle lavorazioni');
    var usati = {};
    a.lavorazioni.forEach(function (l) {
      ensure(60); barra(l.nome.trim(), NAVY, [255, 255, 255], 11.5); sp(1); if (l.descr) tx(l.descr, 9.5, 'italic'); sp(1);
      if (l.lavoratori && l.lavoratori.length) { lab('Lavoratori impegnati:'); lista(l.lavoratori, 1); }
      lab('Misure Preventive e Protettive, aggiuntive a quelle del PSC, riportate nell\'apposito capitolo:'); if (l.dpi) tx('DPI' + (l.dpiTitolo ? ' (' + l.dpiTitolo + ')' : '') + ': devono essere forniti: ' + l.dpi, 9.5, 'italic', 4);
      if (l.rischiLav && l.rischiLav.length) { lab('Rischi a cui è esposto il lavoratore:'); lista(l.rischiLav, 1); }
      if (l.macchineAttrezzi && l.macchineAttrezzi.length) { lab('Attrezzi e macchine utilizzati:'); lista(l.macchineAttrezzi, 1); l.macchineAttrezzi.forEach(function (m) { usati[K(m)] = 1; }); }
      if (l.rischiMA) { lab('Rischi generati dall\'uso di macchine e attrezzi:'); tx(l.rischiMA, 9.5); }
      sp(4);
    });
    // rischi e misure (solo quelli delle lavorazioni del PSC)
    var nomiL = a.lavorazioni.map(function (l) { return K(l.nome); });
    np(); cap('Rischi individuati nelle lavorazioni e misure preventive e protettive');
    Object.keys(lib.rischi).forEach(function (k) {
      var r = lib.rischi[k], gr = r.gruppi.filter(function (g) { return g.lavorazioni.some(function (n) { return nomiL.some(function (m) { return m === K(n) || m.indexOf(K(n)) >= 0 || K(n).indexOf(m) >= 0; }); }) || (!g.lavorazioni.length); });
      if (!gr.length) return; ensure(30); sott('RISCHIO: "' + r.rischio + '"');
      gr.forEach(function (g) {
        var ln = g.lavorazioni.concat(g.macchine || [], g.attrezzi || []); if (ln.length) tx('Nelle lavorazioni: ' + ln.join('; '), 9.5, 'bold', 2);
        (g.blocchi || []).forEach(function (b) { if (b.tipo) tx(b.tipo + (b.extra ? ': ' + b.extra : ''), 9.5, 'bold', 4); (b.voci || []).forEach(function (v) { tx((v.titolo ? v.titolo + '. ' : '') + v.testo, 9.5, 'normal', 6); }); });
        sp(1);
      });
    });
    // schede attrezzi e macchine (libreria fissa) — solo quelle usate
    function schedeDi(tipo, titolo) {
      var els = Object.keys(lib[tipo]).map(function (k) { return lib[tipo][k]; }).filter(function (s) { return usati[K(s.nome)]; }); if (!els.length) return;
      np(); cap(titolo);
      els.forEach(function (s) { ensure(40); barra(s.nome, [222, 228, 242], NAVY, 11.5); tx(s.descr, 9.5, 'italic'); sp(1); if (s.rischi.length) { lab('Rischi generati dall\'uso:'); lista(s.rischi, 1); } lab('Misure preventive e protettive:'); tx(s.misure.join(' ').replace(/\s+/g, ' '), 9.5, 'normal', 4); sp(4); });
    }
    schedeDi('attrezzi', 'Attrezzature utilizzate nelle lavorazioni'); schedeDi('macchine', 'Macchine utilizzate nelle lavorazioni');
    if (a.potenza.length) { np(); cap('Potenza sonora attrezzature e macchine'); tx('(art. 190, D.Lgs. 81/2008 e s.m.i.)', 9, 'italic'); sp(1); a.potenza.forEach(function (p) { tx(p.testo + ' — ' + p.db.toFixed(1) + ' dB(A) — scheda ' + p.scheda, 9.5, 'normal', 2); }); }
    // sezioni scritte (d,e,g,h,i,l)
    [['d', 'Ponteggi, opere provvisionali, macchine e impianti utilizzati'], ['e', 'Sostanze e preparati pericolosi'], ['g', 'Misure preventive e protettive integrative rispetto al PSC'], ['h', 'Procedure complementari e di dettaglio richieste dal PSC'], ['i', 'Dispositivi di protezione individuale'], ['l', 'Documentazione su informazione e formazione dei lavoratori']].forEach(function (s) {
      if (!c.sez[s[0]]) return; np(); cap(s[1]); String(c.sez[s[0]]).split('\n').forEach(function (l) { if (!l.trim()) sp(1.5); else tx(l.replace(/^- /, '•  '), 10); });
    });
    // indice
    var ii;
    doc.setPage(pagIndice); y = 24; cap('INDICE', false); indice.forEach(function (x) { doc.setFont('helvetica', 'normal'); doc.setFontSize(10.5); doc.setTextColor(0); doc.setFont('helvetica', 'bold'); doc.setTextColor.apply(doc, NAVY); doc.text(String(ii = (typeof ii === 'number' ? ii + 1 : 1)), L + 2, y); doc.setFont('helvetica', 'normal'); doc.setTextColor(0); doc.text(doc.splitTextToSize(x[0], W - 30)[0], L + 12, y); doc.setTextColor.apply(doc, NAVY); doc.text(String(x[1]), L + W - 2, y, { align: 'right' }); doc.setDrawColor(215, 220, 232); doc.setLineWidth(0.2); doc.line(L, y + 2.4, L + W, y + 2.4); y += 8; });
    var n = doc.getNumberOfPages(); for (var i = 2; i <= n; i++) { doc.setPage(i); doc.setDrawColor.apply(doc, AMB); doc.setLineWidth(0.6); doc.line(L, 280, L + 22, 280); doc.setDrawColor(200); doc.setLineWidth(0.2); doc.line(L + 22, 280, L + W, 280); doc.setFont('helvetica', 'normal'); doc.setFontSize(7.5); doc.setTextColor(90); doc.text(doc.splitTextToSize(String(im.ragione || 'Edilizia Crocioni snc') + (im.sede ? ' - ' + im.sede : '') + (im.piva ? ' - P.IVA ' + im.piva : '') + (im.tel ? ' - Tel. ' + im.tel : ''), W - 26)[0], L, 285); doc.setFont('helvetica', 'bold'); doc.text('Pag. ' + i + ' / ' + n, L + W, 285, { align: 'right' }); }
    return doc.output('arraybuffer');
  });
}
function creaPdf(c) {
  if (c.psc && c.psc.e && c.psc.e.certus) return creaPdfCertus(c);
  return Promise.all([jsPdf(), logoData()]).then(function (r) {
    var lg = r[1], doc = new window.jspdf.jsPDF({ unit: 'mm', format: 'a4', compress: true }), L = 18, W = 174, y = 20, o = c.psc ? c.psc.e.opera : {};
    function np() { doc.addPage(); y = 20; }
    function riga(t, sz, bold, col, ind) { doc.setFont('helvetica', bold ? 'bold' : 'normal'); doc.setFontSize(sz); doc.setTextColor.apply(doc, col || [20, 20, 20]); doc.splitTextToSize(t, W - (ind || 0)).forEach(function (l) { if (y > 277) np(); doc.text(l, L + (ind || 0), y); y += sz * 0.42 + 1.3; }); }
    if (lg) { var hh = 24, ww = hh * lg.w / lg.h; doc.addImage(lg.d, 'JPEG', L, y - 4, ww, hh); y += hh + 8; }
    doc.setFont('helvetica', 'bold'); doc.setFontSize(26); doc.setTextColor(20, 20, 20); doc.text('PIANO OPERATIVO', L, y); y += 11; doc.text('DI SICUREZZA', L, y); y += 9;
    doc.setFontSize(10); doc.setFont('helvetica', 'normal'); doc.setTextColor(90); doc.text('ai sensi del D.Lgs. 81/2008, art. 89 comma 1 lett. h) e Allegato XV punto 3.2', L, y); y += 14;
    doc.setFillColor(255, 155, 33); doc.rect(L, y, W, 1.6, 'F'); y += 10;
    [['Impresa esecutrice', c.impresa.ragione], ['Cantiere', c.nome], ['Opera', o.descrizione], ['Indirizzo', o.indirizzo], ['Committente', o.committente], ['Coordinatore esecuzione', o.cse], ['Data redazione', fmt(new Date().toISOString().slice(0, 10))]].forEach(function (x) { if (!x[1]) return; riga(x[0].toUpperCase(), 8, true, [120, 120, 120]); riga(x[1], 12, false); y += 2; });
    y += 12; riga('Firma del datore di lavoro: ______________________________', 11, false); y += 6; riga('Firma del RSPP: ______________________________', 11, false); y += 6; riga('Firma del RLS: ______________________________', 11, false);
    np(); var indice = [];
    SEZ.forEach(function (s, si) {
      var t = c.sez[s.k]; if (!t) return; if (si === 0) np(); else if (y > 225) np(); else y += 8;
      indice.push([s.t, doc.getNumberOfPages()]);
      doc.setFillColor(255, 155, 33); doc.rect(L, y - 6, W, 9, 'F'); doc.setFont('helvetica', 'bold'); doc.setFontSize(12); doc.setTextColor(26, 16, 0); doc.text(doc.splitTextToSize(s.t, W - 4)[0], L + 2, y); y += 10;
      String(t).split('\n').forEach(function (ln) {
        if (!ln.trim()) { y += 2.5; return; } var da = /\[DA (COMPLETARE|VERIFICARE)/.test(ln), col = da ? [200, 30, 30] : [20, 20, 20];
        if (/^- /.test(ln)) { riga('•', 10, false, col, 0); y -= 4.2 + 1.3; doc.setFont('helvetica', 'normal'); riga(ln.slice(2), 10, false, col, 5); }
        else if (/^[A-ZÀ-Ú0-9 ’'\/\(\)\-]{6,}$/.test(ln.trim()) || /^(Lavorazione|LAVORAZIONE)\b/.test(ln)) { y += 1; riga(ln, 10.5, true, col); }
        else riga(ln, 10, /^(Rischi|Dal PSC|Misura integrativa dell|DPI):/.test(ln), col);
      });
    });
    doc.setPage(2); y = 24; doc.setFont('helvetica', 'bold'); doc.setFontSize(16); doc.setTextColor(20, 20, 20); doc.text('INDICE', L, y); y += 4; doc.setFillColor(255, 155, 33); doc.rect(L, y, W, 1.2, 'F'); y += 10;
    indice.forEach(function (x) { doc.setFont('helvetica', 'normal'); doc.setFontSize(11); doc.text(doc.splitTextToSize(x[0], W - 20)[0], L, y); doc.text(String(x[1]), L + W, y, { align: 'right' }); y += 8; });
    y += 6; doc.setFontSize(9); doc.setTextColor(110); doc.splitTextToSize('Le parti contrassegnate [DA COMPLETARE] o [DA VERIFICARE] devono essere completate o verificate dal datore di lavoro e dal RSPP prima della firma. Le parti indicate «Dal PSC» riportano il contenuto del Piano di Sicurezza e di Coordinamento del cantiere.', W).forEach(function (l) { doc.text(l, L, y); y += 4.5; });
    var n = doc.getNumberOfPages(); for (var i = 1; i <= n; i++) { doc.setPage(i); doc.setFont('helvetica', 'normal'); doc.setFontSize(8); doc.setTextColor(120); doc.text('POS – ' + (c.nome || '') + ' – ' + c.impresa.ragione, L, 289); doc.text('pag. ' + i + ' di ' + n, 192, 289, { align: 'right' }); }
    return doc.output('arraybuffer');
  });
}
function scarica(blob, nome) { var u = URL.createObjectURL(blob), a = document.createElement('a'); a.href = u; a.download = nome; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(u); }, 30000); }
function nomePdf(c) { return 'POS_' + (c.nome || 'cantiere').replace(/[^\w\-]+/g, '_').slice(0, 40) + '.pdf'; }
function esportaPdf(c, allegati) {
  busy = 'gen:PDF'; render();
  var fine = function () { busy = ''; render(); };
  creaPdf(c).then(function (ab) {
    if (!allegati) { scarica(new Blob([ab], { type: 'application/pdf' }), nomePdf(c)); return; }
    return pdfLib().then(function () { return PDFLib.PDFDocument.load(ab); }).then(function (out) {
      var A = arch(), saltati = [], seq = Promise.resolve();
      squadra(c).forEach(function (s) {
        seq = seq.then(function () { return PDFLib.StandardFonts ? out.embedFont(PDFLib.StandardFonts.HelveticaBold) : null; }).then(function (f) {
          var pg = out.addPage([595, 842]); pg.drawText('ALLEGATI', { x: 50, y: 600, size: 14, font: f }); pg.drawText(s.nome, { x: 50, y: 570, size: 24, font: f }); if (s.mansione) pg.drawText(s.mansione, { x: 50, y: 545, size: 13 });
          var d = docsDi(s.nome, A).filter(function (x) { return x.file; }), sq2 = Promise.resolve();
          d.forEach(function (x) { sq2 = sq2.then(function () { return fgetOn(x.id); }).then(function (b) {
            if (!b) { saltati.push(s.nome + ': ' + (x.tipo || 'documento')); return; }
            return b.arrayBuffer().then(function (buf) {
              if (/pdf/i.test(b.type || x.file.type || '') || /\.pdf$/i.test(x.file.name || '')) return window.aggiungiPdf(out, PDFLib, buf);
              var jpg = /jpe?g/i.test(b.type || x.file.type || ''); return (jpg ? out.embedJpg(buf) : out.embedPng(buf)).then(function (im) { var p = out.addPage([595, 842]), k = Math.min(515 / im.width, 760 / im.height); p.drawImage(im, { x: 40, y: 800 - im.height * k, width: im.width * k, height: im.height * k }); });
            });
          }).catch(function () { saltati.push(s.nome + ': ' + (x.tipo || 'documento')); }); });
          return sq2;
        });
      });
      return seq.then(function () { return out.save(); }).then(function (bytes) { scarica(new Blob([bytes], { type: 'application/pdf' }), nomePdf(c)); if (saltati.length) toast(saltati.length + ' file non inclusi (non su questo dispositivo): ' + saltati.slice(0, 2).join('; ')); });
    });
  }).then(fine, function (e) { fine(); toast('PDF non riuscito: ' + e.message); });
}

/* ---- eventi */
var ACT = {
  nuovo: nuovoCantiere,
  apri: function (d) { ui.id = d.id; ui.v = 'cant'; ui.tab = 'psc'; ui.edit = false; render(); },
  lista: function () { ui.v = 'lista'; render(); },
  tab: function (d) { ui.tab = d.v; ui.edit = false; render(); },
  delcant: function () { var c = cur(); if (confirm('Eliminare il POS «' + (c.nome || 'senza nome') + '» e i suoi dati?')) { idb().then(function (d) { d.transaction('files', 'readwrite').objectStore('files').delete('pos_psc_' + c.id); }).catch(function () { }); P.cantieri = P.cantieri.filter(function (x) { return x.id !== c.id; }); save(); ui.v = 'lista'; render(); toast('Eliminato'); } },
  delstile: function (d) { if (confirm('Eliminare questo stile di esempio?')) { P.stili = P.stili.filter(function (s) { return s.id !== d.id; }); save(); render(); } },
  editpsc: function () { ui.edit = true; render(); },
  annpsc: function () { ui.edit = false; render(); },
  repsc: function () { if (confirm('Sostituire il PSC? I dati letti verranno rifatti (le sezioni del POS già scritte restano).')) $('#fpsc').click(); },
  delpsc: function () { var c = cur(); if (confirm('Eliminare il PSC caricato e i dati letti? Le sezioni del POS già scritte restano.')) { c.psc = null; ui.err = ''; save(); idb().then(function (d) { d.transaction('files', 'readwrite').objectStore('files').delete('pos_psc_' + c.id); }).catch(function () { }); render(); toast('PSC eliminato'); } },
  leggi: function (d) {
    var c = cur(), k = d.k, s = SEZ.filter(function (x) { return x.k === k; })[0];
    var o = document.createElement('div'); o.id = 'leggiov';
    o.style.cssText = 'position:fixed;inset:0;z-index:9999;background:#0b1229;display:flex;flex-direction:column;padding:12px;gap:10px';
    o.innerHTML = '<div style="display:flex;gap:10px;align-items:center"><h3 style="flex:1;margin:0;color:#9db7ff;font-size:17px">' + esc(s.t) + '</h3><button class="btn" id="leggichiudi">Chiudi e salva</button></div><textarea id="leggita" style="flex:1;width:100%;font-size:17px;line-height:1.55;padding:14px;background:#111c3d;color:#fff;border:1px solid #3a4a80;border-radius:10px;resize:none"></textarea>';
    document.body.appendChild(o);
    var ta = o.querySelector('#leggita'); ta.value = c.sez[k] || '';
    function chiudi() { c.sez[k] = ta.value; save(); o.remove(); render(); }
    o.querySelector('#leggichiudi').onclick = chiudi;
    ta.addEventListener('input', function () { c.sez[k] = ta.value; save(); });
    ta.focus();
  },
  copiasez: function (d) {
    var c = cur(), k = d.k, p0 = promptSez(c, k), base = p0.slice(0, p0.indexOf('SEZIONE ' + k + ')')), sez = p0.slice(p0.indexOf('SEZIONE ' + k + ')'));
    var t = base + 'FONTI: basati sulle fonti caricate nel Progetto, in particolare sul D.Lgs. 81/2008 e sul suo Allegato XV (punto 3.2 per il POS). COMPITO: scrivi SOLO la sezione seguente e rispondi con il solo testo della sezione, senza JSON, senza introduzioni e senza markdown.\n\n' + sez;
    function ok() { toast('Richiesta copiata: incollala nel Progetto, poi incolla qui la risposta'); }
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(ok, function () { openModal('<h2>Copia la richiesta</h2><textarea rows="10" onfocus="this.select()">' + esc(t) + '</textarea><div class="foot"><button class="btn" data-act="chiudi">Chiudi</button></div>'); });
    else openModal('<h2>Copia la richiesta</h2><textarea rows="10" onfocus="this.select()">' + esc(t) + '</textarea><div class="foot"><button class="btn" data-act="chiudi">Chiudi</button></div>');
  },
  copiarichiesta: function () {
    var c = cur(), ks = ['b', 'c', 'd', 'e', 'g', 'h', 'i'], p0 = promptSez(c, 'b'), base = p0.slice(0, p0.indexOf('SEZIONE b)'));
    var t = base + 'FONTI: basati sulle fonti caricate nel Progetto, in particolare sul D.Lgs. 81/2008 (Testo Unico) e sul suo Allegato XV (contenuti minimi dei piani di sicurezza nei cantieri, punto 3.2 per il POS); cita gli articoli solo se li trovi nelle fonti. COMPITO: scrivi TUTTE le sezioni seguenti del POS e rispondi con UN SOLO blocco di codice JSON del tipo {"b":"testo","c":"testo","d":"testo","e":"testo","g":"testo","h":"testo","i":"testo"}. Dentro ogni testo vai a capo con \\n, niente markdown. Usa le fonti e le regole del Progetto.\n\n' + ks.map(function (k) { var p = promptSez(c, k); return p.slice(p.indexOf('SEZIONE ' + k + ')')); }).join('\n\n');
    function ok() { toast('Richiesta copiata: incollala nel Progetto «POS Cantiere»'); }
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(ok, function () { openModal('<h2>Copia la richiesta</h2><textarea rows="10" onfocus="this.select()">' + esc(t) + '</textarea><div class="foot"><button class="btn" data-act="chiudi">Chiudi</button></div>'); });
    else openModal('<h2>Copia la richiesta</h2><textarea rows="10" onfocus="this.select()">' + esc(t) + '</textarea><div class="foot"><button class="btn" data-act="chiudi">Chiudi</button></div>');
  },
  incollatesti: function () { openModal('<h2>Incolla i testi di Claude</h2><p class="muted">Incolla la risposta del Progetto (il blocco JSON).</p><textarea id="ptesti" rows="10" placeholder="{ ... }"></textarea><div class="foot"><button class="btn sec2" data-act="chiudi">Annulla</button><button class="btn" data-act="importatesti">Importa</button></div>'); },
  importatesti: function () {
    var c = cur(), t = $('#ptesti').value, m = t.match(/\{[\s\S]*\}/), j; if (!m) { toast('Non trovo i testi: incolla tutto il blocco JSON'); return; }
    try { j = JSON.parse(m[0]); } catch (e) { toast('Il blocco incollato non è completo: copialo tutto e riprova'); return; }
    var n = 0; ['b', 'c', 'd', 'e', 'g', 'h', 'i'].forEach(function (k) { if (typeof j[k] === 'string' && j[k].trim()) { c.sez[k] = j[k].replace(/\\n/g, '\n'); n++; } });
    save(); closeModal(); render(); toast(n + ' sezioni importate: controllale e correggi se serve');
  },
  copiaprompt: function () {
    var t = PROMPT_PSC + '\nSe il PSC ha più di 100 pagine, caricalo in più parti e unisci tu i risultati in un solo oggetto JSON. Rispondi con un unico blocco di codice JSON.';
    function ok() { toast('Istruzioni copiate: incollale in una chat con Claude e carica il PSC'); }
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(ok, function () { openModal('<h2>Copia le istruzioni</h2><textarea rows="10" onfocus="this.select()">' + esc(t) + '</textarea><div class="foot"><button class="btn" data-act="chiudi">Chiudi</button></div>'); });
    else openModal('<h2>Copia le istruzioni</h2><textarea rows="10" onfocus="this.select()">' + esc(t) + '</textarea><div class="foot"><button class="btn" data-act="chiudi">Chiudi</button></div>');
  },
  incolla: function () { openModal('<h2>Incolla i dati del PSC</h2><p class="muted">Incolla la risposta che ti ha dato Claude in chat (il blocco JSON).</p><textarea id="pjson" rows="10" placeholder="{ ... }"></textarea><div class="foot"><button class="btn sec2" data-act="chiudi">Annulla</button><button class="btn" data-act="importa">Importa</button></div>'); },
  chiudi: closeModal,
  importa: function () {
    var c = cur(), t = $('#pjson').value, m = t.match(/\{[\s\S]*\}/); if (!m) { toast('Non trovo i dati: incolla tutto il blocco JSON'); return; }
    var j; try { j = JSON.parse(m[0]); } catch (e) { toast('Dati incompleti o con errori: chiedi a Claude di rifarli'); return; }
    c.psc = { nome: 'Importato da chat', letto: Date.now(), e: normPsc(j) }; if (!c.nome && c.psc.e.opera.descrizione) c.nome = (c.psc.e.opera.indirizzo || c.psc.e.opera.descrizione).slice(0, 60);
    save(); closeModal(); ui.err = ''; render(); toast('Dati importati: controllali e correggi se serve');
  },
  addlav: function () { var c = cur(); leggiForm(c); c.psc.e.lavorazioni.push({ nome: 'Nuova lavorazione', fase: '', rif: '', rischi: [], misure: [], dpi: [] }); save(); render(); },
  dellav: function (d) { var c = cur(); leggiForm(c); c.psc.e.lavorazioni.splice(+d.i, 1); save(); render(); },
  rileggi: function () { var c = cur(), im = impresaDa(arch()); Object.keys(im).forEach(function (k) { if (k === 'datore') c.ruoli.datore = im.datore || c.ruoli.datore; else c.impresa[k] = im[k]; }); save(); render(); toast('Dati riletti da Archivio Ditta'); },
  gen: function (d) { var c = cur(); busy = 'gen:' + d.k; render(); generaSez(c, d.k).then(function () { busy = ''; render(); toast('Sezione aggiornata'); }, function (e) { busy = ''; render(); toast(e.message); }); },
  gentutto: function () { var c = cur(); if (Object.keys(c.sez).length && !confirm('Riscrivere tutte le sezioni? Le modifiche fatte a mano andranno perse.')) return; generaTutto(c); },
  ver: function () { verificaAI(cur()); },
  pdf: function () { esportaPdf(cur(), false); },
  pdfall: function () { esportaPdf(cur(), true); }
};
document.addEventListener('click', function (ev) {
  var a = ev.target.closest('[data-act]'); if (a) { ev.preventDefault(); var f = ACT[a.dataset.act]; if (f) f(a.dataset); return; }
  var dz = ev.target.closest('[data-drop]'); if (dz) { var i = $(dz.dataset.drop === 'psc' ? '#fpsc' : '#fstile'); if (i) i.click(); }
});
document.addEventListener('change', function (ev) {
  var t = ev.target;
  if (t.id === 'fpsc' || t.id === 'fstile') { var f = t.files && t.files[0]; t.value = ''; if (f) { if (t.id === 'fpsc') leggiPsc(cur(), f); else leggiStile(f); } return; }
  if (t.dataset && t.dataset.fill) { var c3 = cur(); if (t.value) { var cur0 = String(getp(c3, t.dataset.fill) || ''), nv = t.value; if (nv === '__tutti__') nv = Array.prototype.slice.call(t.options).map(function (o) { return o.value; }).filter(function (v) { return v && v !== '__tutti__'; }).join(', '); else if (t.dataset.multi && cur0) { nv = cur0.split(/\s*,\s*/).indexOf(nv) >= 0 ? cur0 : cur0 + ', ' + nv; } setp(c3, t.dataset.fill, nv); save(); var inp = t.parentNode.querySelector('input'); if (inp) inp.value = nv; t.value = ''; } return; }
  if (t.dataset && t.dataset.ck) { var c4 = cur(), cur4 = String(getp(c4, t.dataset.ck) || '').split(/\s*,\s*/).filter(Boolean), j = cur4.indexOf(t.value); if (t.checked && j < 0) cur4.push(t.value); if (!t.checked && j >= 0) cur4.splice(j, 1); setp(c4, t.dataset.ck, cur4.join(', ')); save(); var inp4 = t.closest('.p-fig').querySelector('input[data-p]'); if (inp4) inp4.value = cur4.join(', '); return; }
  if (t.dataset && t.dataset.sq) { var c = cur(), arr = c.sq[t.dataset.sq], i = arr.indexOf(t.value); if (t.checked && i < 0) arr.push(t.value); if (!t.checked && i >= 0) arr.splice(i, 1); save(); return; }
  if (t.dataset && t.dataset.p) { var c2 = cur(); if (c2) { setp(c2, t.dataset.p, t.value); save(); if (t.dataset.p === 'nome') { var h = $('.dhead h1'); if (h) h.textContent = t.value || 'Nuovo cantiere'; } } }
});
document.addEventListener('submit', function (ev) { if (ev.target.id === 'fpscf') { ev.preventDefault(); var c = cur(); leggiForm(c); save(); ui.edit = false; render(); toast('Dati salvati'); } });
['dragenter', 'dragover'].forEach(function (n) { document.addEventListener(n, function (ev) { var z = ev.target.closest && ev.target.closest('[data-drop]'); if (z) { ev.preventDefault(); z.classList.add('over'); } else if (ev.dataTransfer && ev.dataTransfer.types && ev.dataTransfer.types.indexOf('Files') >= 0) ev.preventDefault(); }); });
document.addEventListener('dragleave', function (ev) { var z = ev.target.closest && ev.target.closest('[data-drop]'); if (z) z.classList.remove('over'); });
document.addEventListener('drop', function (ev) {
  var z = ev.target.closest && ev.target.closest('[data-drop]'); if (!ev.dataTransfer || !ev.dataTransfer.files.length) return; ev.preventDefault(); if (!z) return; z.classList.remove('over');
  var f = ev.dataTransfer.files[0]; if (!/pdf/i.test(f.type) && !/\.pdf$/i.test(f.name)) { toast('Serve un file PDF'); return; }
  if (z.dataset.drop === 'psc') leggiPsc(cur(), f); else leggiStile(f);
});
load(); render();
if ('serviceWorker' in navigator && location.protocol.indexOf('http') === 0) navigator.serviceWorker.register('sw.js').catch(function () { });
})();
