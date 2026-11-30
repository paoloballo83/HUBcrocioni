/* POS – Piano Operativo di Sicurezza: carichi il PSC (PDF), l'AI estrae cantiere, figure e lavorazioni,
   tu controlli e scarichi il POS in PDF con i dati della ditta e i lavoratori scelti. */
(function () {
'use strict';
var KEY = 'pos_v1', AK = 'archivio_ditta_v1', PK = 'personale_v1', APIK = 'archivio_ditta_apikey', MODEL_DEFAULT = 'claude-sonnet-5-5';
var PDF_CDN = 'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js';
var RUOLI = [['datore', 'Datore di lavoro'], ['rspp', 'RSPP'], ['rls', 'RLS (rappresentante dei lavoratori)'], ['medico', 'Medico competente'], ['preposto', 'Preposto'],
  ['emergenze', 'Addetti emergenze e antincendio'], ['soccorso', 'Addetti al primo soccorso'], ['soci', 'Soci (uno per riga)'], ['autonomi', 'Lavoratori autonomi abituali (uno per riga)']];
var CAMPI_C = [['denominazione', 'Denominazione del cantiere'], ['indirizzo', 'Indirizzo'], ['descrizione_opera', 'Descrizione dell\'opera'], ['tipo_intervento', 'Tipo di intervento'],
  ['importo_lavori', 'Importo dei lavori'], ['data_inizio', 'Data inizio lavori'], ['durata', 'Durata presunta'], ['num_lavoratori', 'N. massimo lavoratori presenti']];
var CAMPI_F = [['committente', 'Committente'], ['responsabile_lavori', 'Responsabile dei lavori'], ['csp', 'Coordinatore per la progettazione (CSP)'], ['cse', 'Coordinatore per l\'esecuzione (CSE)'],
  ['progettista', 'Progettista'], ['direttore_lavori', 'Direttore dei lavori']];
var OBBL = [['Formazione generale', ['formazione generale lavoratori']], ['Formazione specifica', ['formazione specifica lavoratori', 'aggiornamento formazione lavoratori']], ['Idoneità sanitaria', ['giudizio di idoneità alla mansione']]];

function $(s) { return document.querySelector(s); }
function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
function pad(n) { return (n < 10 ? '0' : '') + n; }
function parse(s) { if (!s || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return null; var p = s.split('-'), d = new Date(+p[0], +p[1] - 1, +p[2]); return isNaN(d) ? null : d; }
function today() { var d = new Date(); return new Date(d.getFullYear(), d.getMonth(), d.getDate()); }
function fmt(s) { var d = parse(s); return d ? pad(d.getDate()) + '/' + pad(d.getMonth() + 1) + '/' + d.getFullYear() : ''; }
function days(s) { var d = parse(s); return d ? Math.round((d - today()) / 86400000) : null; }
function iso(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
var toastT;
function toast(m) { var t = $('#toast'); t.textContent = m; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(function () { t.hidden = true; }, 3200); }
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
  openModal('<h2>Conferma cancellazione</h2><p>' + esc(msg) + '</p>' + (hp ? '<label>Password di cancellazione<input type="password" id="dp" autocomplete="off"></label><div id="dperr" class="small" style="color:#ff8f8f;min-height:18px"></div>' : '') +
    '<div class="foot"><button class="btn sec2" data-act="chiudi">Annulla</button><button class="btn dng" id="cf-yes">' + (label || 'Elimina') + '</button></div>');
  var vai = function () { if (!hp) { closeModal(); onYes(); return; } passHash($('#dp').value).then(function (h) { if (h === hp) { closeModal(); onYes(); } else { $('#dperr').textContent = 'Password errata'; } }); };
  $('#cf-yes').addEventListener('click', vai);
  if (hp) { $('#dp').focus(); $('#dp').addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); vai(); } }); }
}
function closeModal() { var m = $('#modal'); m.hidden = true; m.innerHTML = ''; }
function download(blob, name) { var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1500); }
function b64(file) { return new Promise(function (ok, ko) { var r = new FileReader(); r.onload = function () { ok(String(r.result).split(',')[1]); }; r.onerror = function () { ko(new Error('File non leggibile')); }; r.readAsDataURL(file); }); }
function loadScript(src) { return new Promise(function (ok, ko) { var s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = function () { ko(new Error('rete')); }; document.head.appendChild(s); }); }
function slug(s) { return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-|-$/g, ''); }
function lines(s) { return String(s || '').split('\n').map(function (x) { return x.trim(); }).filter(Boolean); }

/* ---- dati */
var S = { ruoli: {}, pos: [] }, ui = { v: 'list', id: null };
function load() { try { S = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { S = {}; } S.ruoli = S.ruoli || {}; S.pos = Array.isArray(S.pos) ? S.pos : []; }
function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { toast('Memoria piena'); } render(); }
function arch() { try { var a = JSON.parse(localStorage.getItem(AK)) || {}; var lgs = a.legali && a.legali.persone ? a.legali : { sel: '', persone: [] }; return { legali: lgs, iban: (a.iban || []).filter(function (x) { return x.iban; }), docs: a.docs || [], ditta: a.ditta || [], avviso: a.settings && +a.settings.avviso > 0 ? +a.settings.avviso : 30, model: a.settings && a.settings.model }; } catch (e) { return { docs: [], ditta: [], avviso: 30 }; } }
function dittaVoci(A, p) { var v = A.ditta.filter(function (x) { return x.value; }).map(function (x) { return [x.label, x.value]; }), l = A.legali.persone.filter(function (x) { return x.id === ((p && p.legale) || A.legali.sel); })[0]; if (l) { [['Legale rappresentante', l.nome], ['Data di nascita', l.nascita ? fmt(l.nascita) : ''], ['Codice fiscale', l.cf], ['Residenza', l.residenza]].forEach(function (x) { if (x[1]) v.push(x); }); } (A.iban || []).forEach(function (x, i) { v.push(['IBAN' + (x.banca ? ' ' + x.banca : ' ' + (i + 1)), String(x.iban).replace(/(.{4})/g, '$1 ').trim()]); }); return v; }
function persone() { try { return (JSON.parse(localStorage.getItem(PK)) || {}).persone || []; } catch (e) { return []; } }
function cur() { return S.pos.filter(function (x) { return x.id === ui.id; })[0]; }

/* ---- elaborazione PSC con l'AI */
var PROMPT = 'Sei un tecnico della sicurezza nei cantieri (D.Lgs. 81/2008). Ti allego il PSC (Piano di Sicurezza e Coordinamento) di un cantiere. ' +
  'Estrai i dati e prepara i contenuti per il POS di un\'impresa esecutrice. Rispondi SOLO con un oggetto JSON valido (nessun testo fuori dal JSON, nessun markdown), in italiano, con questa struttura:\n' +
  '{"cantiere":{"denominazione":"","indirizzo":"","descrizione_opera":"","tipo_intervento":"","importo_lavori":"","data_inizio":"","durata":"","num_lavoratori":""},' +
  '"figure":{"committente":"","responsabile_lavori":"","csp":"","cse":"","progettista":"","direttore_lavori":""},' +
  '"lavorazioni":[{"nome":"","descrizione":"","fasi":["..."],"attrezzature":["..."],"dpi":["..."],"rischi":[{"rischio":"","livello":"basso|medio|alto","misure":""}]}],' +
  '"interferenze":"","note":""}\n' +
  'Regole: 1) Per cantiere e figure riporta SOLO ciò che è scritto nel PSC (nome, e dove presenti indirizzo, telefono, e-mail, P.IVA); se manca, lascia stringa vuota, non inventare. ' +
  '2) Le figure cambiano da cantiere a cantiere: prendile sempre dal PSC. ' +
  '3) Per le lavorazioni elenca quelle previste dal PSC (o, se indicato sotto, solo quelle di competenza dell\'impresa); per ognuna: descrizione breve, fasi, attrezzature e macchine, DPI, rischi principali con livello e misure di prevenzione e protezione, ricavandoli dal PSC e completandoli con le buone prassi e la normativa (Allegato XV, Titoli del D.Lgs. 81/2008). Sii concreto e conciso: massimo 6 rischi per lavorazione, misure in una o due frasi. ' +
  '4) "interferenze": sintesi delle interferenze e delle misure di coordinamento previste dal PSC. 5) "note": informazioni utili del PSC non classificabili altrove (accessi, viabilità, impianti, servizi igienici, emergenze).';
function elabora(file, hint) {
  var key = localStorage.getItem(APIK);
  if (!key) return Promise.reject(new Error('Manca la chiave API: inseriscila in Archivio Ditta → Altro → Lettura automatica dei documenti.'));
  if (file.size > 20 * 1048576) return Promise.reject(new Error('Il PSC supera 20 MB.'));
  return b64(file).then(function (data) {
    return fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' },
      body: JSON.stringify({ model: arch().model || MODEL_DEFAULT, max_tokens: 16000, messages: [{ role: 'user', content: [{ type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: data } },
        { type: 'text', text: PROMPT + (hint ? '\nLavorazioni di competenza della nostra impresa (considera solo queste): ' + hint : '') }] }] })
    });
  }).then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error((j.error && j.error.message) || 'Errore ' + r.status); return j; }); })
    .then(function (j) {
      var t = (j.content || []).map(function (c) { return c.text || ''; }).join(''), a = t.indexOf('{'), b = t.lastIndexOf('}');
      if (j.stop_reason === 'max_tokens') throw new Error('Il PSC è molto ricco e la risposta si è interrotta: riprova indicando le lavorazioni della ditta nel campo apposito.');
      if (a < 0 || b < a) throw new Error('Risposta non leggibile, riprova.');
      return JSON.parse(t.slice(a, b + 1));
    });
}

/* ---- viste */
function render() { (ui.v === 'scheda' && cur()) ? vistaScheda() : vistaLista(); }
function vistaLista() {
  ui.v = 'list';
  var h = '<div class="dhead" style="align-items:center"><h1 style="flex:1">POS</h1><button class="btn sec2 sm" data-act="ruoli">Dati ditta POS</button><button class="btn" data-act="nuovo">+ Nuovo POS</button></div>' +
    '<p class="muted small" style="margin:-4px 0 14px">Carica il PSC in PDF: il programma legge cantiere, figure e lavorazioni e prepara il POS con i dati della ditta.</p>';
  if (!S.pos.length) { $('#main').innerHTML = h + '<div class="empty"><h3>Nessun POS</h3><p>Premi "+ Nuovo POS" e scegli il PSC del cantiere.</p></div>'; return; }
  $('#main').innerHTML = h + '<div class="list">' + S.pos.slice().sort(function (a, b) { return b.creato - a.creato; }).map(function (p) {
    return '<div class="row st-prossimo" data-act="apri" data-id="' + esc(p.id) + '" style="cursor:pointer"><div class="bar"></div><div class="rmain"><div class="rt">' + esc(p.c.denominazione || p.c.indirizzo || p.nome || 'POS') + '</div>' +
      '<div class="rs">' + esc([p.c.indirizzo, p.f.committente].filter(Boolean).join(' · ')) + '</div></div><div class="rd"><span>' + p.lav.length + ' lavorazioni</span><span>' + new Date(p.creato).toLocaleDateString('it-IT') + '</span></div></div>';
  }).join('') + '</div>';
}
function blocco(titolo, act, corpo) { return '<div class="box"><div style="display:flex;align-items:center;gap:8px"><h3 style="flex:1;margin:0">' + titolo + '</h3>' + (act ? '<button class="btn sm sec2" data-act="' + act + '">Modifica</button>' : '') + '</div>' + corpo + '</div>'; }
function kvh(pairs, o) { var r = pairs.filter(function (x) { return o[x[0]]; }).map(function (x) { return '<div class="kv"><div style="cursor:default"><div class="k">' + esc(x[1]) + '</div><div class="v">' + esc(o[x[0]]) + '</div></div></div>'; }).join(''); return r ? '<div class="list" style="margin-top:10px">' + r + '</div>' : '<p class="muted small">Nessun dato.</p>'; }
function vistaScheda() {
  var p = cur(), pers = persone(), A0 = arch();
  var h = '<div class="dhead" style="align-items:center"><button class="btn sec2 sm" data-act="lista">← Elenco</button><h1 style="flex:1;font-size:22px">' + esc(p.c.denominazione || 'POS') + '</h1></div>' +
    '<div class="banner org"><div class="bt">Bozza elaborata dall\'AI<small>Controlla ogni sezione prima di usare il POS: va verificato e firmato dal datore di lavoro.</small></div></div>' +
    blocco('Cantiere', 'mod-c', kvh(CAMPI_C, p.c)) + blocco('Figure del cantiere (dal PSC)', 'mod-f', kvh(CAMPI_F, p.f)) +
    blocco('Lavorazioni (' + p.lav.length + ')', null, '<div class="list" style="margin-top:10px">' + p.lav.map(function (l, i) {
      return '<div class="kv"><div data-act="mod-l" data-id="' + i + '"><div class="k">' + esc(l.nome || 'Lavorazione') + '</div><div class="v">' + (l.rischi || []).length + ' rischi · ' + (l.attrezzature || []).length + ' attrezzature</div></div></div>';
    }).join('') + '</div><div class="bar-actions" style="margin-top:10px"><button class="btn sm sec2" data-act="nuova-l">+ Lavorazione</button></div>') +
    '<div class="box"><h3>Legale rappresentante in questo POS</h3><div class="bar-actions" style="margin-top:8px">' + A0.legali.persone.map(function (s) { return '<button class="btn sm ' + (s.id === (p.legale || A0.legali.sel) ? '' : 'sec2') + '" data-act="sceglileg" data-id="' + esc(s.id) + '">' + esc(s.nome) + '</button>'; }).join('') + '</div></div>' +
    blocco('Lavoratori in cantiere', null, (pers.length ? '<div class="checks" style="margin-top:10px">' + pers.map(function (x) { return '<label><input type="checkbox" data-act="lav-pers" data-id="' + esc(x.id) + '"' + (p.lavoratori.indexOf(x.id) >= 0 ? ' checked' : '') + '>' + esc(x.nome) + (x.mansione ? ' <span class="muted small">' + esc(x.mansione) + '</span>' : '') + '</label>'; }).join('') + '</div>' : '<p class="muted small">Nessuna persona nel modulo Personale.</p>') +
      '<label style="margin-top:10px">Altri presenti (autonomi, subappaltatori: uno per riga)<textarea id="extra">' + esc(p.extra || '') + '</textarea></label>') +
    (p.interf ? blocco('Interferenze (dal PSC)', null, '<p class="small">' + esc(p.interf) + '</p>') : '') +
    '<div class="bar-actions"><button class="btn" data-act="docx">Scarica Word (modificabile)</button><button class="btn sec2" data-act="pdf">Scarica PDF</button><button class="btn dng sm" data-act="elimina">Elimina</button></div>';
  $('#main').innerHTML = h;
  var ex = $('#extra'); if (ex) ex.addEventListener('input', function () { p.extra = ex.value; try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { } });
}

/* ---- modali */
function formCampi(titolo, campi, o, onSave) {
  openModal('<h2>' + titolo + '</h2><form id="frm" novalidate>' + campi.map(function (c) {
    return '<label>' + esc(c[1]) + '<textarea name="' + c[0] + '" style="min-height:' + (c[2] || 44) + 'px">' + esc(o[c[0]] || '') + '</textarea></label>';
  }).join('') + '<div class="foot"><button type="button" class="btn sec2" data-act="chiudi">Annulla</button><button class="btn" type="submit">Salva</button></div></form>');
  $('#frm').addEventListener('submit', function (ev) { ev.preventDefault(); var r = {}; campi.forEach(function (c) { r[c[0]] = $('#frm').elements[c[0]].value.trim(); }); closeModal(); onSave(r); });
}
function formLav(i) {
  var p = cur(), l = i === null ? { nome: '', descrizione: '', fasi: [], attrezzature: [], dpi: [], rischi: [] } : p.lav[i];
  var rt = (l.rischi || []).map(function (r) { return [r.rischio, r.livello, r.misure].join(' :: '); }).join('\n');
  openModal('<h2>' + (i === null ? 'Nuova lavorazione' : 'Lavorazione') + '</h2><form id="frm" novalidate>' +
    '<label>Nome<input name="nome" value="' + esc(l.nome) + '"></label><label>Descrizione<textarea name="descrizione">' + esc(l.descrizione) + '</textarea></label>' +
    '<label>Fasi (una per riga)<textarea name="fasi">' + esc((l.fasi || []).join('\n')) + '</textarea></label><label>Attrezzature e macchine (una per riga)<textarea name="attrezzature">' + esc((l.attrezzature || []).join('\n')) + '</textarea></label>' +
    '<label>DPI (uno per riga)<textarea name="dpi">' + esc((l.dpi || []).join('\n')) + '</textarea></label>' +
    '<label>Rischi: una riga per rischio, nel formato <b>rischio :: basso/medio/alto :: misure</b><textarea name="rischi" style="min-height:160px">' + esc(rt) + '</textarea></label>' +
    '<div class="foot" style="flex-wrap:wrap">' + (i !== null ? '<button type="button" class="btn dng sm" data-act="del-l" data-id="' + i + '">Elimina</button>' : '') + '<button type="button" class="btn sec2" data-act="chiudi">Annulla</button><button class="btn" type="submit">Salva</button></div></form>');
  $('#frm').addEventListener('submit', function (ev) {
    ev.preventDefault(); var f = $('#frm').elements;
    var n = { nome: f.nome.value.trim(), descrizione: f.descrizione.value.trim(), fasi: lines(f.fasi.value), attrezzature: lines(f.attrezzature.value), dpi: lines(f.dpi.value),
      rischi: lines(f.rischi.value).map(function (r) { var q = r.split('::').map(function (x) { return x.trim(); }); var lv = (q[1] || 'medio').toLowerCase(); return { rischio: q[0], livello: /alt/.test(lv) ? 'alto' : /bass/.test(lv) ? 'basso' : 'medio', misure: q.slice(2).join(' :: ') }; }) };
    if (!n.nome) { toast('Scrivi il nome'); return; }
    if (i === null) p.lav.push(n); else p.lav[i] = n; closeModal(); save();
  });
}
function dialogoNuovo() {
  openModal('<h2>Nuovo POS da PSC</h2><form id="frm" novalidate><label>PSC in PDF<input type="file" id="psc" accept="application/pdf,.pdf"></label>' +
    '<label>Lavorazioni che esegue la ditta (facoltativo)<textarea id="hint" placeholder="Es. demolizioni, opere murarie, intonaci, ponteggi. Se vuoto prendo tutte le lavorazioni del PSC."></textarea></label>' +
    '<p class="hint">La lettura usa la tua chiave API (Archivio Ditta → Altro) e può durare uno o due minuti. Il PSC viene inviato ad Anthropic solo per la lettura e non viene salvato qui.</p>' +
    '<div class="foot"><button type="button" class="btn sec2" data-act="chiudi">Annulla</button><button class="btn" type="submit">Elabora il PSC</button></div></form>');
  $('#frm').addEventListener('submit', function (ev) {
    ev.preventDefault(); var f = $('#psc').files[0]; if (!f) { toast('Scegli il PDF del PSC'); return; }
    var hint = $('#hint').value.trim();
    openModal('<h2>Elaboro il PSC…</h2><p>Sto leggendo il documento e preparando le lavorazioni. Può servire uno o due minuti: non chiudere la pagina.</p><div class="aistat">Lettura in corso</div>');
    elabora(f, hint).then(function (r) {
      var c = r.cantiere || {}, fg = r.figure || {};
      var p = { id: uid(), creato: Date.now(), nome: f.name.replace(/\.pdf$/i, ''), c: c, f: fg, lav: (r.lavorazioni || []).map(function (l) { return { nome: l.nome || '', descrizione: l.descrizione || '', fasi: l.fasi || [], attrezzature: l.attrezzature || [], dpi: l.dpi || [], rischi: l.rischi || [] }; }), interf: [r.interferenze, r.note].filter(Boolean).join('\n\n'), lavoratori: [], extra: '' };
      S.pos.push(p); ui = { v: 'scheda', id: p.id }; closeModal(); save(); toast('PSC letto: controlla i dati');
    }, function (e) { openModal('<h2>Non riuscito</h2><p>' + esc(e.message || 'Errore') + '</p><div class="foot"><button class="btn" data-act="chiudi">Chiudi</button></div>'); });
  });
}
function dialogoRuoli() {
  var campi = RUOLI.map(function (r) { return [r[0], r[1], /soci|autonomi|emergenze|soccorso/.test(r[0]) ? 70 : 44]; });
  openModal('<h2>Dati fissi della ditta per il POS</h2><p class="muted small" style="margin-top:-6px">Figure interne, uguali per ogni cantiere. I dati anagrafici (P.IVA, INPS, INAIL…) vengono presi da "Dati ditta".</p><form id="frm" novalidate>' +
    campi.map(function (c) { return '<label>' + esc(c[1]) + '<textarea name="' + c[0] + '" style="min-height:' + c[2] + 'px">' + esc(S.ruoli[c[0]] || '') + '</textarea></label>'; }).join('') +
    '<label>Importa da file (.json)<input type="file" id="imp" accept=".json,application/json"></label>' +
    '<div class="foot"><button type="button" class="btn sec2" data-act="chiudi">Annulla</button><button class="btn" type="submit">Salva</button></div></form>');
  $('#imp').addEventListener('change', function (ev) { var f = ev.target.files[0]; if (!f) return; var r = new FileReader(); r.onload = function () { try { var j = JSON.parse(r.result).ruoli || {}; RUOLI.forEach(function (x) { if (j[x[0]] != null) $('#frm').elements[x[0]].value = j[x[0]]; }); toast('Dati caricati: premi Salva'); } catch (e) { toast('File non valido'); } }; r.readAsText(f); });
  $('#frm').addEventListener('submit', function (ev) { ev.preventDefault(); RUOLI.forEach(function (x) { S.ruoli[x[0]] = $('#frm').elements[x[0]].value.trim(); }); closeModal(); save(); toast('Salvato'); });
}

/* ---- lavoratori: attestati dall'archivio */
function toks(s) { return String(s || '').toLowerCase().replace(/[^a-zàèéìòù' ]/g, ' ').split(/\s+/).filter(Boolean); }
function docsDi(nome, A) { var t = toks(nome); if (!t.length) return []; return A.docs.filter(function (d) { var x = toks(d.intestatario); return x.length && t.every(function (w) { return x.indexOf(w) >= 0; }); }); }
function statoAtt(docs, tipi, avv) {
  var l = docs.filter(function (d) { return tipi.indexOf(String(d.tipo || '').toLowerCase()) >= 0; });
  if (!l.length) return { t: 'Non in archivio', c: [200, 30, 30] };
  l.sort(function (a, b) { return String(b.scadenza || '9999').localeCompare(String(a.scadenza || '9999')); });
  var d = l[0], g = days(d.scadenza);
  if (g === null) return { t: 'Senza scadenza', c: [20, 130, 60] };
  if (g < 0) return { t: 'Scaduto il ' + fmt(d.scadenza), c: [200, 30, 30] };
  return { t: 'Valido fino al ' + fmt(d.scadenza), c: g <= avv ? [210, 110, 0] : [20, 130, 60] };
}

/* ---- PDF */
var BLU = [27, 58, 107], GR = [90, 100, 120];
function logoData() { return new Promise(function (ok) { var i = new Image(); i.onload = function () { var c = document.createElement('canvas'); c.width = i.naturalWidth; c.height = i.naturalHeight; c.getContext('2d').drawImage(i, 0, 0); ok({ d: c.toDataURL('image/png'), w: i.naturalWidth, h: i.naturalHeight }); }; i.onerror = function () { ok(null); }; i.src = 'logo.png'; }); }
function creaPdf(p) {
  return Promise.all([window.jspdf ? 0 : loadScript(PDF_CDN), logoData()]).then(function (v) {
    var logo = v[1], A = arch(), pdf = new window.jspdf.jsPDF({ unit: 'mm', format: 'a4' }), L = 15, R = 195, y = 20, sez = 0;
    var ditta = {}; A.ditta.forEach(function (x) { if (x.value) ditta[String(x.label).toLowerCase()] = x.value; });
    var rs = ditta['ragione sociale'] || 'EDILIZIA CROCIONI snc';
    function nuova(h) { if (y + h > 276) { pdf.addPage(); y = 20; } }
    function testo(t, o) { o = o || {}; var w = o.w || (R - L), tt = pdf.splitTextToSize(String(t), w); pdf.setFont('helvetica', o.b ? 'bold' : o.i ? 'italic' : 'normal'); pdf.setFontSize(o.s || 10); var c = o.c || [30, 35, 55]; pdf.setTextColor(c[0], c[1], c[2]);
      tt.forEach(function (r) { nuova(5); pdf.text(r, o.x || L, y); y += (o.lh || 5); }); }
    function titolo(t) { nuova(22); sez++; pdf.setFillColor(BLU[0], BLU[1], BLU[2]); pdf.rect(L, y - 5.5, R - L, 9, 'F'); pdf.setFillColor(245, 158, 11); pdf.rect(L, y - 5.5, 2.2, 9, 'F');
      pdf.setFont('helvetica', 'bold'); pdf.setFontSize(11.5); pdf.setTextColor(255, 255, 255); pdf.text(sez + '. ' + t.toUpperCase(), L + 5, y + 0.8); y += 11; }
    function sub(t) { nuova(14); pdf.setFont('helvetica', 'bold'); pdf.setFontSize(11); pdf.setTextColor(BLU[0], BLU[1], BLU[2]); pdf.text(t, L, y); pdf.setDrawColor(200, 205, 220); pdf.setLineWidth(0.3); pdf.line(L, y + 1.8, R, y + 1.8); y += 7; }
    function kv(k, val) { if (!val) return; var tt = pdf.splitTextToSize(String(val), 100), kk = (pdf.setFont('helvetica', 'normal'), pdf.setFontSize(9.5), pdf.splitTextToSize(String(k), 68)), n = Math.max(tt.length, kk.length); nuova(n * 5 + 2); pdf.setTextColor(110, 118, 140); pdf.text(kk, L, y);
      pdf.setFont('helvetica', 'bold'); pdf.setTextColor(20, 25, 45); pdf.text(tt, 90, y); y += n * 5 + 1.2; }
    function elenco(arr) { (arr || []).forEach(function (x) { var tt = pdf.splitTextToSize(String(x), R - L - 7); nuova(tt.length * 4.8 + 1); pdf.setFont('helvetica', 'normal'); pdf.setFontSize(9.5); pdf.setTextColor(30, 35, 55); pdf.text('-', L + 2, y); pdf.text(tt, L + 6, y); y += tt.length * 4.8 + 0.8; }); }
    function tabella(cols, righe) {
      var head = function () { pdf.setFillColor(BLU[0], BLU[1], BLU[2]); pdf.rect(L, y - 4.5, R - L, 7, 'F'); pdf.setFont('helvetica', 'bold'); pdf.setFontSize(8.5); pdf.setTextColor(255, 255, 255); var x = L; cols.forEach(function (c) { pdf.text(c[0], x + 1.5, y); x += c[1]; }); y += 5.5; };
      nuova(20); head();
      righe.forEach(function (r, i) {
        var cel = r.map(function (c, k) { return pdf.splitTextToSize(String(c.t == null ? '' : c.t), cols[k][1] - 3); }), n = Math.max.apply(null, cel.map(function (c) { return c.length; })), h = n * 4.2 + 2.6;
        if (y + h > 276) { pdf.addPage(); y = 20; head(); }
        if (i % 2 === 0) { pdf.setFillColor(242, 244, 250); pdf.rect(L, y - 3.8, R - L, h, 'F'); }
        var x = L; r.forEach(function (c, k) { var col = c.c || [30, 35, 55]; pdf.setFont('helvetica', c.b ? 'bold' : 'normal'); pdf.setFontSize(8.5); pdf.setTextColor(col[0], col[1], col[2]); pdf.text(cel[k], x + 1.5, y); x += cols[k][1]; });
        y += h;
      }); y += 3;
    }
    var ruolo = function (k) { return S.ruoli[k] || ''; };
    /* copertina */
    pdf.setFillColor(BLU[0], BLU[1], BLU[2]); pdf.rect(0, 0, 210, 135, 'F'); pdf.setFillColor(245, 158, 11); pdf.rect(0, 135, 210, 3, 'F');
    if (logo) { pdf.setFillColor(255, 255, 255); pdf.roundedRect(L, 15, 62, 36, 3, 3, 'F'); var lh = 30, lw = Math.min(56, lh * logo.w / logo.h); pdf.addImage(logo.d, 'PNG', L + 3, 18, lw, lw * logo.h / logo.w); }
    pdf.setFont('helvetica', 'bold'); pdf.setFontSize(30); pdf.setTextColor(255, 255, 255); pdf.text('PIANO OPERATIVO', L, 80); pdf.text('DI SICUREZZA', L, 93);
    pdf.setFont('helvetica', 'normal'); pdf.setFontSize(10.5); pdf.setTextColor(210, 220, 245); pdf.text('Artt. 89 comma 1 lett. h) e 96 comma 1 lett. g) - Allegato XV punto 3.2 - D.Lgs. 81/2008 e s.m.i.', L, 106);
    pdf.setFontSize(12); pdf.setTextColor(255, 255, 255); pdf.text(pdf.splitTextToSize(rs, 170), L, 122);
    y = 155;
    testo('CANTIERE', { b: 1, s: 10, c: GR }); testo(p.c.denominazione || p.c.indirizzo || '-', { b: 1, s: 15, c: BLU, lh: 7 }); if (p.c.indirizzo && p.c.denominazione) testo(p.c.indirizzo, { s: 11, c: GR, lh: 6 });
    y += 6; if (p.f.committente) { testo('COMMITTENTE', { b: 1, s: 10, c: GR }); testo(p.f.committente, { b: 1, s: 12, lh: 6 }); }
    y += 6; testo('Data di redazione: ' + fmt(iso(new Date())), { s: 10, c: GR });
    pdf.addPage(); y = 20;
    titolo('Dati identificativi dell\'impresa esecutrice');
    dittaVoci(A, p).forEach(function (x) { kv(x[0], x[1]); });
    y += 3;
    titolo('Organizzazione della sicurezza in impresa');
    RUOLI.slice(0, 7).forEach(function (r) { kv(r[1], ruolo(r[0]).replace(/\n/g, ', ')); });
    if (!RUOLI.slice(0, 7).some(function (r) { return ruolo(r[0]); })) testo('Compila "Dati ditta POS" nell\'elenco POS per inserire le figure interne.', { i: 1, c: GR });
    y += 3;
    titolo('Dati del cantiere');
    CAMPI_C.forEach(function (c) { kv(c[1], p.c[c[0]]); });
    y += 3; titolo('Figure di riferimento del cantiere');
    CAMPI_F.forEach(function (c) { kv(c[1], p.f[c[0]]); });
    y += 3; titolo('Lavoratori impiegati in cantiere');
    var pers = persone().filter(function (x) { return p.lavoratori.indexOf(x.id) >= 0; });
    if (pers.length) tabella([['Lavoratore', 46], ['Mansione', 30], ['Formazione generale', 34], ['Formazione specifica', 36], ['Idoneità sanitaria', 34]], pers.map(function (x) {
      var d = docsDi(x.nome, A), g = statoAtt(d, OBBL[0][1], A.avviso), s = statoAtt(d, OBBL[1][1], A.avviso), i = statoAtt(d, OBBL[2][1], A.avviso);
      return [{ t: x.nome, b: 1 }, { t: x.mansione || '-' }, { t: g.t, c: g.c, b: 1 }, { t: s.t, c: s.c, b: 1 }, { t: i.t, c: i.c, b: 1 }];
    })); else testo('Nessun lavoratore selezionato.', { i: 1, c: GR });
    if (ruolo('soci')) { sub('Soci'); elenco(lines(ruolo('soci'))); }
    var altri = lines([ruolo('autonomi'), p.extra].filter(Boolean).join('\n'));
    if (altri.length) { y += 2; sub('Lavoratori autonomi e altri presenti'); elenco(altri); }
    y += 3; titolo('Descrizione delle lavorazioni e valutazione dei rischi');
    testo('Per ogni lavorazione sono indicati fasi, attrezzature, rischi con relativo livello e misure di prevenzione e protezione, da attuare in coordinamento con il PSC.', { i: 1, c: GR }); y += 2;
    var col = { alto: [200, 30, 30], medio: [210, 110, 0], basso: [20, 130, 60] };
    p.lav.forEach(function (l, i) {
      nuova(30); sub((i + 1) + '. ' + (l.nome || 'Lavorazione'));
      if (l.descrizione) { testo(l.descrizione); y += 1.5; }
      if ((l.fasi || []).length) { testo('Fasi di lavoro', { b: 1, c: BLU, s: 9.5 }); elenco(l.fasi); y += 1; }
      if ((l.attrezzature || []).length) { testo('Attrezzature e macchine', { b: 1, c: BLU, s: 9.5 }); elenco(l.attrezzature); y += 1; }
      if ((l.rischi || []).length) { y += 1; tabella([['Rischio', 52], ['Livello', 20], ['Misure di prevenzione e protezione', 108]], l.rischi.map(function (r) { return [{ t: r.rischio, b: 1 }, { t: String(r.livello || '').toUpperCase(), c: col[r.livello] || col.medio, b: 1 }, { t: r.misure }]; })); }
      if ((l.dpi || []).length) { testo('DPI', { b: 1, c: BLU, s: 9.5 }); elenco(l.dpi); }
      y += 4;
    });
    if (p.interf) { titolo('Interferenze e coordinamento (dal PSC)'); testo(p.interf); y += 3; }
    titolo('Gestione delle emergenze e primo soccorso');
    testo('Chi rileva una situazione di emergenza avvisa subito il preposto o il datore di lavoro e, se necessario, chiama il numero unico di emergenza 112. Le vie di esodo e le uscite devono restare libere. In cantiere devono essere presenti e accessibili la cassetta di primo soccorso e i mezzi di estinzione, secondo quanto previsto dal PSC.');
    y += 2; kv('Addetti emergenze e antincendio', ruolo('emergenze').replace(/\n/g, ', ')); kv('Addetti primo soccorso', ruolo('soccorso').replace(/\n/g, ', ')); y += 4;
    titolo('Firme');
    testo('Il presente POS è redatto dall\'impresa esecutrice ai sensi dell\'art. 96 del D.Lgs. 81/2008 e messo a disposizione del Coordinatore per l\'esecuzione e dei lavoratori.', { c: GR });
    y += 8; nuova(40);
    [['Il Datore di lavoro', ruolo('datore')], ['L\'RSPP', ruolo('rspp')], ['L\'RLS', ruolo('rls')], ['Per presa visione il CSE', p.f.cse]].forEach(function (f) {
      nuova(22); pdf.setFont('helvetica', 'bold'); pdf.setFontSize(9.5); pdf.setTextColor(BLU[0], BLU[1], BLU[2]); pdf.text(f[0], L, y);
      if (f[1]) { pdf.setFont('helvetica', 'normal'); pdf.setTextColor(90, 100, 120); pdf.text(pdf.splitTextToSize(String(f[1]).replace(/\n/g, ', '), 80)[0], L, y + 5); }
      pdf.setDrawColor(120, 125, 140); pdf.setLineWidth(0.3); pdf.line(105, y + 8, R, y + 8); y += 18;
    });
    var tot = pdf.getNumberOfPages(), o = new Date();
    for (var k = 2; k <= tot; k++) {
      pdf.setPage(k); pdf.setFont('helvetica', 'normal'); pdf.setFontSize(8); pdf.setTextColor(130, 135, 150); pdf.setDrawColor(200, 205, 220); pdf.setLineWidth(0.3); pdf.line(15, 284, 195, 284);
      pdf.text('POS - ' + (p.c.denominazione || p.c.indirizzo || '') + ' - ' + rs, 15, 289); pdf.text('Pagina ' + k + ' di ' + tot, 195, 289, { align: 'right' });
    }
    return pdf;
  });
}


/* ---- Word modificabile (.docx) */
function creaDocx(p) {
  return Promise.all([window.docx ? 0 : loadScript('docx.js'), logoData()]).then(function (v) {
    var D = window.docx, logo = v[1], A = arch(), ruolo = function (k) { return S.ruoli[k] || ''; };
    var BL = '1B3A6B', GRY = '5A6478', col = { alto: 'C81E1E', medio: 'D26E00', basso: '14823C' };
    var rs = ''; A.ditta.forEach(function (x) { if (x.value && /ragione sociale/i.test(x.label)) rs = x.value; }); rs = rs || 'EDILIZIA CROCIONI snc';
    var T = function (t, o) { o = o || {}; return new D.TextRun({ text: String(t == null ? '' : t), bold: !!o.b, italics: !!o.i, color: o.c, size: o.s || 20, font: 'Arial' }); };
    var P = function (t, o) { o = o || {}; return new D.Paragraph({ children: [T(t, o)], spacing: { after: o.after == null ? 80 : o.after, before: o.before || 0 }, alignment: o.al }); };
    var multi = function (t, o) { return String(t || '').split('\n').filter(Boolean).map(function (r) { return P(r, o); }); };
    var sez = 0, out = [];
    var H = function (t) { sez++; out.push(new D.Paragraph({ children: [T(sez + '. ' + t.toUpperCase(), { b: 1, c: 'FFFFFF', s: 23 })], shading: { type: D.ShadingType.CLEAR, fill: BL, color: 'auto' }, spacing: { before: 280, after: 140 }, keepNext: true, border: { left: { style: D.BorderStyle.SINGLE, size: 24, color: 'F59E0B', space: 6 } } })); };
    var Sub = function (t) { out.push(new D.Paragraph({ children: [T(t, { b: 1, c: BL, s: 22 })], spacing: { before: 200, after: 80 }, keepNext: true, border: { bottom: { style: D.BorderStyle.SINGLE, size: 4, color: 'C8CDDC', space: 2 } } })); };
    var bul = function (arr) { (arr || []).forEach(function (x) { out.push(new D.Paragraph({ children: [T(x)], bullet: { level: 0 }, spacing: { after: 40 } })); }); };
    var nob = { style: D.BorderStyle.NONE, size: 0, color: 'FFFFFF' }, nobs = { top: nob, bottom: nob, left: nob, right: nob };
    var thin = { style: D.BorderStyle.SINGLE, size: 4, color: 'C8CDDC' }, bord = { top: thin, bottom: thin, left: thin, right: thin };
    var cell = function (txt, w, o) { o = o || {}; return new D.TableCell({ width: { size: w, type: D.WidthType.PERCENTAGE }, borders: o.nb ? nobs : bord, shading: o.fill ? { type: D.ShadingType.CLEAR, fill: o.fill, color: 'auto' } : undefined, margins: { top: 50, bottom: 50, left: 90, right: 90 },
      children: String(txt == null ? '' : txt).split('\n').map(function (r) { return new D.Paragraph({ children: [T(r, { b: o.b, c: o.c, s: o.s || 18 })], spacing: { after: 20 } }); }) }); };
    var kvt = function (pairs) { var r = pairs.filter(function (x) { return x[1]; }); if (!r.length) return; out.push(new D.Table({ width: { size: 100, type: D.WidthType.PERCENTAGE }, rows: r.map(function (x) { return new D.TableRow({ children: [cell(x[0], 34, { nb: 1, c: '6E768C', s: 19 }), cell(x[1], 66, { nb: 1, b: 1, s: 19 })] }); }) })); out.push(P('', { after: 60 })); };
    var tab = function (cols, rows) { out.push(new D.Table({ width: { size: 100, type: D.WidthType.PERCENTAGE }, rows: [new D.TableRow({ tableHeader: true, children: cols.map(function (c) { return cell(c[0], c[1], { fill: BL, c: 'FFFFFF', b: 1, s: 17 }); }) })].concat(rows.map(function (r, i) { return new D.TableRow({ cantSplit: true, children: r.map(function (c, k) { return cell(c.t, cols[k][1], { b: c.b, c: c.c, fill: i % 2 ? undefined : 'F2F4FA' }); }) }); })) })); out.push(P('', { after: 80 })); };
    /* copertina */
    if (logo) { var bin = atob(logo.d.split(',')[1]), u8 = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i); var lw = 170, lh = Math.round(lw * logo.h / logo.w); out.push(new D.Paragraph({ children: [new D.ImageRun({ data: u8, type: 'png', transformation: { width: lw, height: lh } })], spacing: { after: 300 } })); }
    out.push(new D.Paragraph({ children: [T('PIANO OPERATIVO', { b: 1, c: BL, s: 60 })], spacing: { before: 600, after: 0 } }));
    out.push(new D.Paragraph({ children: [T('DI SICUREZZA', { b: 1, c: BL, s: 60 })], spacing: { after: 200 } }));
    out.push(P('Artt. 89 comma 1 lett. h) e 96 comma 1 lett. g) - Allegato XV punto 3.2 - D.Lgs. 81/2008 e s.m.i.', { c: GRY, s: 20, after: 300 }));
    out.push(P(rs, { b: 1, s: 26, c: BL, after: 400 }));
    out.push(P('CANTIERE', { b: 1, c: GRY, s: 18, after: 0 })); out.push(P(p.c.denominazione || p.c.indirizzo || '-', { b: 1, s: 30, c: BL, after: 0 })); if (p.c.denominazione && p.c.indirizzo) out.push(P(p.c.indirizzo, { c: GRY, s: 22 }));
    if (p.f.committente) { out.push(P('COMMITTENTE', { b: 1, c: GRY, s: 18, after: 0, before: 240 })); multi(p.f.committente, { b: 1, s: 24 }).forEach(function (x) { out.push(x); }); }
    out.push(P('Data di redazione: ' + fmt(iso(new Date())), { c: GRY, before: 240 }));
    out.push(new D.Paragraph({ children: [new D.PageBreak()] }));
    H('Dati identificativi dell\'impresa esecutrice'); kvt(dittaVoci(A, p));
    H('Organizzazione della sicurezza in impresa'); kvt(RUOLI.slice(0, 7).map(function (r) { return [r[1], ruolo(r[0]).replace(/\n/g, ', ')]; }));
    H('Dati del cantiere'); kvt(CAMPI_C.map(function (c) { return [c[1], p.c[c[0]]]; }));
    H('Figure di riferimento del cantiere'); kvt(CAMPI_F.map(function (c) { return [c[1], p.f[c[0]]]; }));
    H('Lavoratori impiegati in cantiere');
    var pers = persone().filter(function (x) { return p.lavoratori.indexOf(x.id) >= 0; });
    var cc = function (c) { return c[0].toString(16).padStart(2, '0') + c[1].toString(16).padStart(2, '0') + c[2].toString(16).padStart(2, '0'); };
    if (pers.length) tab([['Lavoratore', 24], ['Mansione', 16], ['Formazione generale', 20], ['Formazione specifica', 20], ['Idoneità sanitaria', 20]], pers.map(function (x) {
      var d = docsDi(x.nome, A), g = statoAtt(d, OBBL[0][1], A.avviso), s = statoAtt(d, OBBL[1][1], A.avviso), i = statoAtt(d, OBBL[2][1], A.avviso);
      return [{ t: x.nome, b: 1 }, { t: x.mansione || '-' }, { t: g.t, c: cc(g.c), b: 1 }, { t: s.t, c: cc(s.c), b: 1 }, { t: i.t, c: cc(i.c), b: 1 }];
    })); else out.push(P('Nessun lavoratore selezionato.', { i: 1, c: GRY }));
    if (ruolo('soci')) { Sub('Soci'); bul(lines(ruolo('soci'))); }
    var altri = lines([ruolo('autonomi'), p.extra].filter(Boolean).join('\n')); if (altri.length) { Sub('Lavoratori autonomi e altri presenti'); bul(altri); }
    H('Descrizione delle lavorazioni e valutazione dei rischi');
    out.push(P('Per ogni lavorazione sono indicati fasi, attrezzature, rischi con relativo livello e misure di prevenzione e protezione, da attuare in coordinamento con il PSC.', { i: 1, c: GRY }));
    p.lav.forEach(function (l, i) {
      Sub((i + 1) + '. ' + (l.nome || 'Lavorazione')); if (l.descrizione) out.push(P(l.descrizione));
      if ((l.fasi || []).length) { out.push(P('Fasi di lavoro', { b: 1, c: BL, after: 40 })); bul(l.fasi); }
      if ((l.attrezzature || []).length) { out.push(P('Attrezzature e macchine', { b: 1, c: BL, after: 40, before: 80 })); bul(l.attrezzature); }
      if ((l.rischi || []).length) { out.push(P('', { after: 40 })); tab([['Rischio', 26], ['Livello', 10], ['Misure di prevenzione e protezione', 64]], l.rischi.map(function (r) { return [{ t: r.rischio, b: 1 }, { t: String(r.livello || '').toUpperCase(), c: col[r.livello] || col.medio, b: 1 }, { t: r.misure }]; })); }
      if ((l.dpi || []).length) { out.push(P('DPI', { b: 1, c: BL, after: 40 })); bul(l.dpi); }
    });
    if (p.interf) { H('Interferenze e coordinamento (dal PSC)'); multi(p.interf).forEach(function (x) { out.push(x); }); }
    H('Gestione delle emergenze e primo soccorso');
    out.push(P('Chi rileva una situazione di emergenza avvisa subito il preposto o il datore di lavoro e, se necessario, chiama il numero unico di emergenza 112. Le vie di esodo e le uscite devono restare libere. In cantiere devono essere presenti e accessibili la cassetta di primo soccorso e i mezzi di estinzione, secondo quanto previsto dal PSC.'));
    kvt([['Addetti emergenze e antincendio', ruolo('emergenze').replace(/\n/g, ', ')], ['Addetti primo soccorso', ruolo('soccorso').replace(/\n/g, ', ')]]);
    H('Firme');
    out.push(P('Il presente POS è redatto dall\'impresa esecutrice ai sensi dell\'art. 96 del D.Lgs. 81/2008 e messo a disposizione del Coordinatore per l\'esecuzione e dei lavoratori.', { c: GRY, after: 240 }));
    [['Il Datore di lavoro', ruolo('datore')], ['L\'RSPP', ruolo('rspp')], ['L\'RLS', ruolo('rls')], ['Per presa visione il CSE', p.f.cse]].forEach(function (f) {
      out.push(new D.Paragraph({ children: [T(f[0], { b: 1, c: BL }), T(f[1] ? '   ' + String(f[1]).replace(/\n/g, ', ') : '', { c: GRY })], spacing: { before: 280, after: 0 } }));
      out.push(new D.Paragraph({ children: [T('_____________________________________________')], alignment: D.AlignmentType.RIGHT }));
    });
    var doc = new D.Document({ creator: rs, title: 'POS - ' + (p.c.denominazione || ''), styles: { default: { document: { run: { font: 'Arial', size: 20 } } } },
      sections: [{ properties: { page: { margin: { top: 1000, bottom: 1000, left: 1000, right: 1000 } } },
        footers: { default: new D.Footer({ children: [new D.Paragraph({ children: [T('POS - ' + (p.c.denominazione || p.c.indirizzo || '') + ' - ' + rs + '    Pagina ', { c: '828796', s: 16 }), new D.TextRun({ children: [D.PageNumber.CURRENT], color: '828796', size: 16, font: 'Arial' })], alignment: D.AlignmentType.CENTER })] }) },
        children: out }] });
    return D.Packer.toBlob(doc);
  });
}

/* ---- azioni */
var ACT = {
  nuovo: dialogoNuovo, ruoli: dialogoRuoli, chiudi: closeModal,
  apri: function (d) { ui = { v: 'scheda', id: d.id }; render(); window.scrollTo(0, 0); },
  lista: function () { ui = { v: 'list', id: null }; render(); },
  'mod-c': function () { var p = cur(); formCampi('Dati del cantiere', CAMPI_C.map(function (c) { return [c[0], c[1], c[0] === 'descrizione_opera' ? 90 : 44]; }), p.c, function (r) { p.c = r; save(); }); },
  'mod-f': function () { var p = cur(); formCampi('Figure del cantiere', CAMPI_F.map(function (c) { return [c[0], c[1], 60]; }), p.f, function (r) { p.f = r; save(); }); },
  sceglileg: function (d) { cur().legale = d.id; save(); },
  'mod-l': function (d) { formLav(+d.id); }, 'nuova-l': function () { formLav(null); },
  'del-l': function (d) { var p = cur(); confermaElimina('Eliminare questa lavorazione?', function () { p.lav.splice(+d.id, 1); save(); }); },
  'lav-pers': function (d, t) { var p = cur(), i = p.lavoratori.indexOf(d.id); if (t.checked && i < 0) p.lavoratori.push(d.id); if (!t.checked && i >= 0) p.lavoratori.splice(i, 1); try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { } },
  elimina: function () { var p = cur(); confermaElimina('Eliminare questo POS?', function () { S.pos = S.pos.filter(function (x) { return x.id !== p.id; }); ui = { v: 'list', id: null }; save(); toast('POS eliminato'); }); },
  docx: function () { var p = cur(); toast('Preparo il file Word…'); creaDocx(p).then(function (b) { download(b, 'POS-' + slug(p.c.denominazione || p.c.indirizzo || p.nome) + '.docx'); toast('Word scaricato: lo apri e lo modifichi'); }, function (e) { console.error(e); toast('Non riesco a creare il file Word'); }); },
  pdf: function () { var p = cur(); toast('Preparo il PDF…'); creaPdf(p).then(function (pdf) { pdf.save('POS-' + slug(p.c.denominazione || p.c.indirizzo || p.nome) + '.pdf'); toast('PDF scaricato'); }, function () { toast('Per creare il PDF serve la connessione a internet'); }); }
};
document.addEventListener('click', function (ev) {
  var t = ev.target.closest('[data-act]'); if (!t) { if (ev.target.id === 'modal') closeModal(); return; }
  var a = ACT[t.getAttribute('data-act')]; if (!a) return; if (t.tagName !== 'INPUT') ev.preventDefault();
  a({ id: t.getAttribute('data-id') }, t);
});
load(); render();
if ('serviceWorker' in navigator && location.protocol.indexOf('http') === 0) navigator.serviceWorker.register('sw.js').catch(function () { });
})();
