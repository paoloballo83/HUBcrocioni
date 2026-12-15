/* PiMUS – dati variabili dei Piani di Montaggio, Uso e Smontaggio: committente, cantiere, squadra (con attestati), ponteggio. Dati fissi della ditta salvati una sola volta. */
(function () {
'use strict';
var KEY = 'pimus_v1', AK = 'archivio_ditta_v1', PK = 'personale_v1';
var DITTA = [['impresa', 'Impresa'], ['datore', 'Datore di lavoro'], ['sede_legale', 'Sede legale'], ['sede_op', 'Sede operativa'], ['tel', 'Telefono'], ['fax', 'Fax'], ['email', 'E-mail'], ['cciaa', 'Iscrizione C.C.I.A.A.'], ['ccnl', 'Contratto collettivo'], ['inail', 'Posizione INAIL'], ['inps', 'Posizione INPS'], ['cassa', 'Posizione Cassa Edile']];
var DITTA0 = { impresa: 'EDILIZIA CROCIONI SNC', datore: 'CROCIONI STEFANO', sede_legale: 'VIA LUIGI EINAUDI 12 - MACERATA', sede_op: 'VIA LUIGI EINAUDI 12 - MACERATA', tel: '0733 492868', fax: '0733 492868', email: 'crocioniedilizia@gmail.com', cciaa: '01288400433', ccnl: 'EDILE ARTIGIANATO', inail: '3945683', inps: '4402761224', cassa: '826 CEDAM' };
var GRUPPI = [
  { id: 'com', t: 'Committente e cantiere', f: [['committente', 'Committente', 'text'], ['comune', 'Comune', 'text'], ['cantiere', 'Cantiere / indirizzo', 'text'], ['intervento', 'Intervento (es. SISMA 2016)', 'text'], ['cup', 'CUP', 'text'], ['cig', 'CIG', 'text'], ['luogo', 'Luogo di emissione', 'text'], ['data', 'Mese e anno', 'text']] },
  { id: 'luo', t: 'Luogo di lavoro', f: [['contesto', 'Contesto (strada, marciapiede, confinanti…)', 'text'], ['opera', 'Opera', 'text'], ['telefono', 'Telefono cantiere / preposto', 'text']] },
  { id: 'pon', t: 'Ponteggio', f: [['tipologia', 'Tipologia', 'text'], ['marca', 'Marca', 'text'], ['modello', 'Modello', 'text'], ['autorizzazione', 'Autorizzazione ministeriale (decreto n. e data)', 'text'], ['disegno', 'Disegno esecutivo', 'text'], ['progetto', 'Progetto del ponteggio (se previsto)', 'text']] },
  { id: 'fir', t: 'Redazione', f: [['redattore', 'Redattore del PiMUS', 'text'], ['revisione', 'Data / descrizione revisione', 'text']] }
];
var D = { ditta: {}, pimus: [] }, ui = { v: 'lista', id: null, q: '' };
function $(s, r) { return (r || document).querySelector(s); }
function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function uid() { return 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
var tt; function toast(m) { var t = $('#toast'); t.textContent = m; t.hidden = false; clearTimeout(tt); tt = setTimeout(function () { t.hidden = true; }, 2400); }
function load() {
  try { var d = JSON.parse(localStorage.getItem(KEY)); if (d && Array.isArray(d.pimus)) D = d; } catch (e) { }
  D.ditta = D.ditta || {}; Object.keys(DITTA0).forEach(function (k) { if (D.ditta[k] == null) D.ditta[k] = DITTA0[k]; });
  D.pimus.forEach(function (p) { p.campi = p.campi || {}; p.squadra = p.squadra || []; p.att = p.att || {}; });
}
function save() { try { localStorage.setItem(KEY, JSON.stringify(D)); } catch (e) { toast('Spazio pieno: non riesco a salvare'); } }
function cur() { return D.pimus.filter(function (p) { return p.id === ui.id; })[0]; }
function nomi() { try { var P = JSON.parse(localStorage.getItem(PK)) || {}; return (P.persone || []).map(function (x) { return x.nome; }).filter(Boolean); } catch (e) { return []; } }
function arch() { try { var a = JSON.parse(localStorage.getItem(AK)) || {}; return Array.isArray(a.docs) ? a.docs : []; } catch (e) { return []; } }
function toks(s) { return String(s || '').toLowerCase().replace(/[^a-zàèéìòù' ]/g, ' ').split(/\s+/).filter(Boolean); }
function giorni(s) { var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s || ''); if (!m) return null; var n = new Date(); n.setHours(0, 0, 0, 0); return Math.round((new Date(+m[1], m[2] - 1, +m[3]) - n) / 864e5); }
function docsDi(nome) { var t = toks(nome); if (!t.length) return []; return arch().filter(function (d) { var x = toks(d.intestatario); return x.length && t.every(function (w) { return x.indexOf(w) >= 0; }); }); }
function fd(s) { var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s || ''); return m ? m[3] + '/' + m[2] + '/' + m[1] : ''; }

function lista() {
  var q = ui.q.trim().toLowerCase(), L = D.pimus.filter(function (p) { return !q || JSON.stringify(p.campi).toLowerCase().indexOf(q) >= 0; });
  var h = '<div style="display:flex;gap:8px;margin-bottom:10px"><input id="q" type="search" placeholder="Cerca (committente, cantiere…)" value="' + esc(ui.q) + '" style="margin:0;flex:1"><button class="btn" data-act="nuovo">+ Nuovo PiMUS</button></div>';
  h += '<div class="box"><button class="btn sec2 sm" data-act="ditta">Dati della ditta (fissi)</button> <span class="muted small">Si scrivono una volta sola e valgono per tutti i PiMUS.</span></div>';
  if (!L.length) h += '<div class="box"><p class="muted">' + (D.pimus.length ? 'Nessun PiMUS trovato.' : 'Nessun PiMUS. Premi «+ Nuovo PiMUS».') + '</p></div>';
  else h += '<div class="list">' + L.map(function (p) { var k = p.campi; return '<div class="row st-ok" data-act="apri" data-v="' + p.id + '" style="cursor:pointer"><span class="bar"></span><div style="flex:1;min-width:0"><b>' + esc(k.committente || 'PiMUS senza committente') + '</b><div class="muted small">' + esc([k.cantiere, k.comune, k.data].filter(Boolean).join(' · ')) + '</div></div></div>'; }).join('') + '</div>';
  $('#main').innerHTML = h;
  $('#q').addEventListener('input', function () { ui.q = this.value; var p = this.selectionStart; lista(); var i = $('#q'); i.focus(); try { i.setSelectionRange(p, p); } catch (e) { } });
}
function inp(k, lab, v, attr) { return '<label>' + esc(lab) + '<input ' + attr + '="' + k + '" value="' + esc(v) + '" autocomplete="off"></label>'; }
function attestati(p) {
  var h = '';
  p.squadra.forEach(function (s) {
    if (!s.nome) return; var L = docsDi(s.nome);
    h += '<div style="border:1px solid var(--line);border-radius:10px;padding:9px 10px;margin-bottom:7px"><b>' + esc(s.nome) + '</b> <span class="muted small">(' + esc(s.ruolo) + ')</span>';
    if (!L.length) h += '<div class="muted small">Nessun attestato trovato in Archivio Ditta. Caricalo lì con il nome «' + esc(s.nome) + '» come intestatario.</div>';
    else h += L.map(function (d) { var g = giorni(d.scadenza), c = g === null ? 'var(--muted)' : g < 0 ? '#ff5a6e' : g <= 60 ? '#f5a623' : '#3ecf8e', t = g === null ? 'senza scadenza' : g < 0 ? 'SCADUTO il ' + fd(d.scadenza) : 'valido fino al ' + fd(d.scadenza);
      return '<label style="display:flex;gap:8px;align-items:center;margin:4px 0;font-size:14px"><input type="checkbox" style="width:auto;margin:0" data-at="' + esc(d.id) + '"' + (p.att[d.id] === false ? '' : ' checked') + '><span style="flex:1;min-width:0">' + esc(d.tipo || d.titolo || 'Attestato') + (d.file ? ' 📎' : '') + '</span><span style="color:' + c + ';font-size:12px;white-space:nowrap">' + t + '</span></label>'; }).join('');
    h += '</div>';
  });
  return h || '<p class="muted small">Aggiungi i lavoratori della squadra: qui compaiono i loro attestati di formazione.</p>';
}
function scheda() {
  var p = cur(); if (!p) { ui.v = 'lista'; return lista(); }
  var h = '<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:12px"><button class="btn sec2 sm" data-act="lista">&larr; Elenco</button><b id="tit" style="flex:1;font-size:18px;min-width:120px">' + esc(p.campi.committente || 'PiMUS') + '</b><button class="btn sm" data-act="word">Scarica PiMUS Word</button><button class="btn sec2 sm" data-act="dup">Duplica</button><button class="btn sec2 sm" data-act="del">Elimina</button></div>';
  GRUPPI.forEach(function (g) { h += '<details class="box" open style="padding:0"><summary style="cursor:pointer;padding:13px 14px;font-weight:700;font-size:16px">' + g.t + '</summary><div style="padding:0 14px 8px"><div class="fgrid">' + g.f.map(function (f) { return inp(f[0], f[1], p.campi[f[0]] || '', 'data-k'); }).join('') + '</div></div></details>'; });
  var att = ['montaggio', 'trasformazione', 'smontaggio'];
  h += '<details class="box" open style="padding:0"><summary style="cursor:pointer;padding:13px 14px;font-weight:700;font-size:16px">Tipo di attività</summary><div style="padding:0 14px 12px;display:flex;gap:14px;flex-wrap:wrap">' + att.map(function (a) { return '<label style="display:flex;gap:6px;align-items:center;margin:0"><input type="checkbox" style="width:auto;margin:0" data-ck="' + a + '"' + (p.campi['a_' + a] !== false ? ' checked' : '') + '>' + a.charAt(0).toUpperCase() + a.slice(1) + '</label>'; }).join('') + '</div></details>';
  h += '<datalist id="nn">' + nomi().map(function (n) { return '<option value="' + esc(n) + '">'; }).join('') + '</datalist>';
  h += '<details class="box" open style="padding:0"><summary style="cursor:pointer;padding:13px 14px;font-weight:700;font-size:16px">Squadra dei lavoratori (' + p.squadra.length + ')</summary><div style="padding:0 14px 12px">' +
    p.squadra.map(function (s, i) { return '<div style="display:flex;gap:6px;margin-bottom:6px"><input list="nn" data-s="' + i + '" data-f="nome" value="' + esc(s.nome) + '" placeholder="Nome e cognome" style="margin:0;flex:2"><select data-s="' + i + '" data-f="ruolo" style="margin:0;flex:1"><option' + (s.ruolo === 'Preposto' ? ' selected' : '') + '>Preposto</option><option' + (s.ruolo !== 'Preposto' ? ' selected' : '') + '>Addetto</option></select><button class="btn sec2 sm" data-act="ds" data-v="' + i + '">✕</button></div>'; }).join('') +
    '<button class="btn sec2 sm" data-act="as">+ Aggiungi lavoratore</button></div></details>';
  h += '<details class="box" open style="padding:0"><summary style="cursor:pointer;padding:13px 14px;font-weight:700;font-size:16px">Attestati di formazione della squadra</summary><div style="padding:0 14px 12px"><p class="muted small" style="margin-top:0">Presi da Archivio Ditta. Spunta quelli da allegare a questo PiMUS.</p><div id="atts">' + attestati(p) + '</div><button class="btn sm" data-act="attpdf">Scarica attestati (PDF unico)</button> <a class="btn sec2 sm" href="archivio.html">Apri Archivio Ditta</a></div></details>';
  h += '<div class="box"><label>Note<textarea rows="3" data-n="1">' + esc(p.note || '') + '</textarea></label></div>';
  $('#main').innerHTML = h;
}
function dittaView() {
  var h = '<div style="display:flex;gap:8px;align-items:center;margin-bottom:12px"><button class="btn sec2 sm" data-act="lista">&larr; Elenco</button><b style="font-size:18px">Dati della ditta</b></div><div class="box"><div class="fgrid">' + DITTA.map(function (f) { return inp(f[0], f[1], D.ditta[f[0]] || '', 'data-d'); }).join('') + '</div></div>';
  $('#main').innerHTML = h;
}
function render() { if (ui.v === 'scheda') scheda(); else if (ui.v === 'ditta') dittaView(); else lista(); }

/* ---------- crea il Word dal modello ---------- */
function libro(url, test) { if (test()) return Promise.resolve(); return new Promise(function (ok, ko) { var t = document.createElement('script'); t.src = url; t.onload = ok; t.onerror = function () { ko(new Error('rete')); }; document.head.appendChild(t); }); }
function xe(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
function creaWord() {
  var p = cur(), k = p.campi, d = D.ditta; toast('Preparo il PiMUS…');
  var sq = p.squadra.filter(function (s) { return s.nome && s.nome.trim(); });
  var attiv = function (n, def) { return k['a_' + n] === false ? 'NO' : def; };
  var V = { COMUNE: (k.comune || '').toUpperCase(), COMMITTENTE: (k.committente || '').toUpperCase(), CANTIERE: k.cantiere, INTERVENTO: k.intervento, CUP: k.cup, CIG: k.cig, LUOGO: k.luogo || 'Macerata', DATA: k.data,
    CONTESTO: k.contesto, OPERA: (k.opera || '').toUpperCase(), EMAIL: d.email, IMPRESA: d.impresa, DATORE: d.datore, SEDE_LEGALE: d.sede_legale, SEDE_OP: d.sede_op, TEL: d.tel, FAX: d.fax, CCIAA: d.cciaa, CCNL: d.ccnl, INAIL: d.inail, INPS: d.inps, CASSA: d.cassa,
    MARCA: k.marca, MODELLO: (k.modello || '').toUpperCase(), TIPOLOGIA: k.tipologia || 'Ponteggio metallico fisso a telai prefabbricati, eseguito sul perimetro del fabbricato oggetto di intervento',
    AUTORIZZAZIONE: k.autorizzazione || 'Allegata', DISEGNO: k.disegno || 'Allegato', PROGETTO: k.progetto || 'Non previsto', MONT: attiv('montaggio', 'SI'), TRAS: attiv('trasformazione', 'SI – se necessario'), SMONT: attiv('smontaggio', 'SI') };
  return Promise.all([libro('https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js', function () { return window.JSZip; }), fetch('pimus_modello.docx?v=' + Date.now()).then(function (r) { if (!r.ok) throw new Error('modello'); return r.arrayBuffer(); })]).then(function (v) {
    return window.JSZip.loadAsync(v[1]);
  }).then(function (z) {
    return z.file('word/document.xml').async('string').then(function (x) {
      x = x.replace(/<w:tr [^>]*>(?:(?!<\/w:tr>).)*?\{\{SQ_NOME\}\}.*?<\/w:tr>/s, function (tr) {
        return (sq.length ? sq : [{ nome: '', ruolo: '' }]).map(function (s) { return tr.replace('{{SQ_NOME}}', xe(String(s.nome).toUpperCase())).replace('{{SQ_RUOLO}}', xe(s.ruolo)); }).join('');
      });
      var at = [];
      sq.forEach(function (s) { var L = docsDi(s.nome).filter(function (a) { return p.att[a.id] !== false; }); if (L.length) at.push(s.nome.toUpperCase() + ': ' + L.map(function (a) { return (a.tipo || a.titolo || 'Attestato') + (a.scadenza ? ' (scad. ' + fd(a.scadenza) + ')' : ''); }).join('; ')); });
      var attXml = at.length ? '<w:t>Attestati di formazione allegati:</w:t>' + at.map(function (r) { return '<w:br/><w:t xml:space="preserve">' + xe(r) + '</w:t>'; }).join('') : '<w:t></w:t>';
      x = x.replace(/<w:t>\{\{ATT\}\}<\/w:t>/, attXml);
      x = x.replace(/\{\{([A-Z_]+)\}\}/g, function (m, n) { return xe(V[n] == null ? '' : V[n]); });
      z.file('word/document.xml', x);
      return z.generateAsync({ type: 'blob', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
    });
  }).then(function (b) {
    var u = URL.createObjectURL(b), a = document.createElement('a'); a.href = u; a.download = 'PiMUS - ' + String(k.committente || 'cantiere').replace(/[^A-Za-z0-9À-ÿ ]+/g, ' ').trim() + '.docx'; document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(u); a.remove(); }, 4000); toast('PiMUS scaricato');
  }).catch(function (e) { toast('Errore: ' + (e.message === 'rete' ? 'serve internet' : e.message)); });
}

/* ---------- PDF unico con i file degli attestati spuntati ---------- */
function odb() { return new Promise(function (ok, ko) { var r = indexedDB.open('archivio_ditta', 2); r.onupgradeneeded = function () { var n = r.result.objectStoreNames; if (!n.contains('files')) r.result.createObjectStore('files'); if (!n.contains('meta')) r.result.createObjectStore('meta'); }; r.onsuccess = function () { ok(r.result); }; r.onerror = function () { ko(r.error); }; }); }
function fget(id) { return odb().then(function (d) { return new Promise(function (ok, ko) { var q = d.transaction('files', 'readonly').objectStore('files').get(id); q.onsuccess = function () { ok(q.result || null); }; q.onerror = function () { ko(q.error); }; }); }); }
function fgetOn(id) { return (window.HubSync && HubSync.prendi) ? HubSync.prendi(id) : fget(id); }
function immagine(blob) {
  return new Promise(function (ok, ko) {
    var u = URL.createObjectURL(blob), i = new Image();
    i.onload = function () { var k = Math.min(1, 1700 / Math.max(i.naturalWidth, i.naturalHeight)), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(i.naturalWidth * k)); c.height = Math.max(1, Math.round(i.naturalHeight * k)); var x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(i, 0, 0, c.width, c.height); URL.revokeObjectURL(u); c.toBlob(function (b) { b.arrayBuffer().then(function (ab) { ok({ bytes: ab, w: c.width, h: c.height }); }); }, 'image/jpeg', 0.72); };
    i.onerror = function () { URL.revokeObjectURL(u); ko(); }; i.src = u;
  });
}
function creaAttestatiPdf() {
  var p = cur(), L = [];
  p.squadra.forEach(function (s) { if (s.nome) docsDi(s.nome).forEach(function (d) { if (p.att[d.id] !== false && d.file && !L.some(function (x) { return x.id === d.id; })) L.push(d); }); });
  if (!L.length) { toast('Nessun file di attestato da unire'); return; } toast('Unisco ' + L.length + ' file…');
  libro('https://cdnjs.cloudflare.com/ajax/libs/pdf-lib/1.17.1/pdf-lib.min.js', function () { return window.PDFLib; }).then(function () {
    var PL = window.PDFLib, saltati = [], seq = Promise.resolve(), out;
    return PL.PDFDocument.create().then(function (o) { out = o; L.forEach(function (d) {
      seq = seq.then(function () { return fgetOn(d.id); }).then(function (b) {
        var nome = (d.tipo || 'Attestato') + ' (' + (d.intestatario || '') + ')';
        if (!b) { saltati.push(nome + ': file non su questo dispositivo'); return; }
        var t = (b.type || d.file.type || '').toLowerCase(), nm = String(d.file.name || '').toLowerCase();
        if (t.indexOf('pdf') >= 0 || /\.pdf$/.test(nm)) return b.arrayBuffer().then(function (ab) { return window.aggiungiPdf(out, PL, ab); }).catch(function () { saltati.push(nome); });
        if (t.indexOf('image') === 0) return immagine(b).then(function (im) { return out.embedJpg(im.bytes).then(function (img) { var W = 595, H = 842, m = 28, k = Math.min((W - 2 * m) / im.w, (H - 2 * m) / im.h, 1), w = im.w * k, h = im.h * k, pg = out.addPage([W, H]); pg.drawImage(img, { x: (W - w) / 2, y: (H - h) / 2, width: w, height: h }); }); }).catch(function () { saltati.push(nome); });
        saltati.push(nome);
      });
    }); return seq; }).then(function () { if (!out.getPageCount()) throw new Error('vuoto'); return out.save(); }).then(function (u8) {
      var u = URL.createObjectURL(new Blob([u8], { type: 'application/pdf' })), a = document.createElement('a'); a.href = u; a.download = 'Attestati formazione - ' + String(p.campi.committente || 'cantiere').replace(/[^A-Za-z0-9À-ÿ ]+/g, ' ').trim() + '.pdf'; document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(u); a.remove(); }, 4000);
      toast(saltati.length ? 'Scaricato, ma ' + saltati.length + ' non inclusi: ' + saltati.slice(0, 2).join('; ') : 'PDF attestati scaricato');
    });
  }).catch(function (e) { toast(e.message === 'vuoto' ? 'Nessun file leggibile: controlla gli attestati in Archivio' : 'Serve la connessione a internet'); });
}
var A = {
  attpdf: function () { creaAttestatiPdf(); },
  word: function () { creaWord(); },
  nuovo: function () { var p = { id: uid(), campi: { luogo: 'Macerata' }, squadra: [], att: {}, note: '' }; D.pimus.unshift(p); save(); ui.id = p.id; ui.v = 'scheda'; render(); },
  apri: function (d) { ui.id = d.v; ui.v = 'scheda'; render(); window.scrollTo(0, 0); },
  lista: function () { ui.v = 'lista'; render(); },
  ditta: function () { ui.v = 'ditta'; render(); },
  as: function () { cur().squadra.push({ nome: '', ruolo: 'Addetto' }); save(); scheda(); },
  ds: function (d) { cur().squadra.splice(+d.v, 1); save(); scheda(); },
  dup: function () { var p = JSON.parse(JSON.stringify(cur())); p.id = uid(); p.campi.committente = (p.campi.committente || '') + ' (copia)'; D.pimus.unshift(p); save(); ui.id = p.id; toast('Duplicato: cambia i dati'); scheda(); },
  del: function () { var p = cur(); window.confermaPass('Eliminare il PiMUS «' + (p.campi.committente || 'senza nome') + '»?', function () { D.pimus = D.pimus.filter(function (x) { return x.id !== p.id; }); save(); ui.v = 'lista'; render(); toast('Eliminato'); }, 'Elimina'); }
};
document.addEventListener('click', function (e) { var t = e.target.closest('[data-act]'); if (!t || !A[t.dataset.act]) return; if (t.tagName === 'BUTTON') e.preventDefault(); A[t.dataset.act](t.dataset); });
document.addEventListener('input', function (e) {
  var t = e.target, p = cur();
  if (t.dataset.d) { D.ditta[t.dataset.d] = t.value; save(); return; }
  if (!p || ui.v !== 'scheda') return;
  if (t.dataset.k) { p.campi[t.dataset.k] = t.value; if (t.dataset.k === 'committente') $('#tit').textContent = t.value || 'PiMUS'; }
  else if (t.dataset.s != null && t.dataset.s !== '') { p.squadra[+t.dataset.s][t.dataset.f] = t.value; $('#atts').innerHTML = attestati(p); }
  else if (t.dataset.n) p.note = t.value; else return;
  save();
});
document.addEventListener('change', function (e) {
  var t = e.target, p = cur(); if (!p || ui.v !== 'scheda') return;
  if (t.dataset.ck) { p.campi['a_' + t.dataset.ck] = t.checked; save(); } else if (t.dataset.at) { p.att[t.dataset.at] = t.checked; save(); } else if (t.dataset.f === 'ruolo') { p.squadra[+t.dataset.s].ruolo = t.value; save(); $('#atts').innerHTML = attestati(p); }
});
window.addEventListener('storage', function (e) { if (e.key === KEY) { load(); if (ui.v === 'lista') render(); } });
load(); render();
if ('serviceWorker' in navigator && location.protocol.indexOf('http') === 0) navigator.serviceWorker.register('sw.js').catch(function () { });
})();
