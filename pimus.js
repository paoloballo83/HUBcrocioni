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
  { id: 'fir', t: 'Redazione', f: [['redattore', 'Redattore del PiMUS', 'text'], ['rev_data', 'Data revisione (es. 01/12/2026)', 'text'], ['rev_desc', 'Descrizione controllo / revisione', 'text']] }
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
/* attestati noti (pagine di pimus_attestati.pdf = pimus_att/a-NN.jpg); sc = scadenza letta sul documento */
var CAT = [
  { w: 'Ballini Paolo', r: 'Preposto', d: [['b1', 'Agg. addetti e preposti ponteggi', [1], '2029-06-17'], ['b2', 'Agg. primo soccorso (4 ore)', [2, 3], '2028-02-14'], ['b3', 'Nomina addetto primo soccorso', [4], ''], ['b4', 'Tessera Commissario Sisma', [5], '']] },
  { w: 'Pandolfi Andrea', r: 'Addetto', d: [['p1', 'Idoneità alla mansione', [6], '2027-10-19'], ['p2', 'Agg. preposti', [7], '2028-04-11'], ['p3', 'Agg. addetti e preposti ponteggi', [8], '2029-06-17'], ['p4', 'DPI III cat. anticaduta', [9], '2028-11-11'], ['p5', 'Tessera Commissario Sisma', [10], '']] },
  { w: 'Sardella Marco', r: 'Addetto', d: [['s1', 'Idoneità alla mansione', [11], '2027-10-19'], ['s2', 'Agg. preposti', [12], '2028-04-11'], ['s3', 'Agg. addetti e preposti ponteggi', [13], '2029-06-17'], ['s4', 'DPI III cat. anticaduta', [14], '2028-11-11'], ['s5', 'Tessera Commissario Sisma', [15], '']] },
  { w: 'Carpera Massimo', r: 'Addetto', d: [['c1', 'Idoneità alla mansione', [16], '2027-10-19'], ['c2', 'Agg. addetti e preposti ponteggi', [17], '2029-06-17'], ['c3', 'Tessera Commissario Sisma', [18], '']] }
];
function inSq(p, w) { return p.squadra.filter(function (s) { return String(s.nome).toLowerCase() === w.toLowerCase(); })[0]; }
function scaduto(d) { var g = giorni(d[3]); return g !== null && g < 0; }
/* pagine da allegare: attestati spuntati e non scaduti dei lavoratori in squadra */
function paginePiMUS(p) { var o = []; CAT.forEach(function (c) { if (!inSq(p, c.w)) return; c.d.forEach(function (d) { if (p.att[d[0]] !== false && !scaduto(d)) d[2].forEach(function (n) { o.push(n); }); }); }); return o; }
function sezioneSquadra(p) {
  var h = '<details class="box" open style="padding:0"><summary style="cursor:pointer;padding:13px 14px;font-weight:700;font-size:16px">Squadra e attestati di formazione</summary><div style="padding:0 14px 12px"><p class="muted small" style="margin:0 0 8px">Tocca il nome per mettere il lavoratore in squadra: i suoi attestati vengono allegati al Word. Togli la spunta a quelli che non servono.</p>';
  CAT.forEach(function (c) {
    var s = inSq(p, c.w);
    h += '<div style="border:1px solid ' + (s ? 'var(--accent,#4d8dff)' : 'var(--line)') + ';border-radius:10px;padding:9px 10px;margin-bottom:8px"><div style="display:flex;gap:8px;align-items:center"><label style="flex:1;display:flex;gap:8px;align-items:center;margin:0;font-weight:700"><input type="checkbox" style="width:auto;margin:0" data-tw="' + esc(c.w) + '"' + (s ? ' checked' : '') + '>' + esc(c.w) + '</label>' +
      (s ? '<select data-w="' + esc(c.w) + '" style="margin:0;width:auto"><option' + (s.ruolo === 'Preposto' ? ' selected' : '') + '>Preposto</option><option' + (s.ruolo !== 'Preposto' ? ' selected' : '') + '>Addetto</option></select>' : '') + '</div>';
    if (s) h += c.d.map(function (d) {
      var g = giorni(d[3]), sc = scaduto(d), col = g === null ? 'var(--muted)' : sc ? '#ff5a6e' : g <= 60 ? '#f5a623' : '#3ecf8e', t = g === null ? 'senza scadenza' : sc ? 'SCADUTO il ' + fd(d[3]) : 'fino al ' + fd(d[3]);
      return '<label style="display:flex;gap:8px;align-items:center;margin:5px 0 0 4px;font-size:14px"><input type="checkbox" style="width:auto;margin:0" data-at="' + d[0] + '"' + (p.att[d[0]] !== false && !sc ? ' checked' : '') + (sc ? ' disabled' : '') + '><span style="flex:1;min-width:0">' + esc(d[1]) + '</span><span style="color:' + col + ';font-size:12px;white-space:nowrap">' + t + '</span></label>'; }).join('');
    h += '</div>';
  });
  var noti = CAT.map(function (c) { return c.w.toLowerCase(); });
  p.squadra.forEach(function (s, i) { if (noti.indexOf(String(s.nome).toLowerCase()) >= 0) return;
    h += '<div style="display:flex;gap:6px;margin-bottom:6px"><input list="nn" data-s="' + i + '" data-f="nome" value="' + esc(s.nome) + '" placeholder="Nome e cognome" style="margin:0;flex:2"><select data-s="' + i + '" data-f="ruolo" style="margin:0;flex:1"><option' + (s.ruolo === 'Preposto' ? ' selected' : '') + '>Preposto</option><option' + (s.ruolo !== 'Preposto' ? ' selected' : '') + '>Addetto</option></select><button class="btn sec2 sm" data-act="ds" data-v="' + i + '">✕</button></div>'; });
  return h + '<button class="btn sec2 sm" data-act="as">+ Altro lavoratore (senza attestati)</button><p class="muted small" style="margin:8px 0 0">' + paginePiMUS(p).length + ' pagine di attestati verranno allegate al Word.</p><button class="btn sec2 sm" style="margin-top:8px" data-act="attpdf">Scarica solo gli attestati (PDF)</button></div></details>';
}
function scheda() {
  var p = cur(); if (!p) { ui.v = 'lista'; return lista(); }
  var h = '<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:12px"><button class="btn sec2 sm" data-act="lista">&larr; Elenco</button><b id="tit" style="flex:1;font-size:18px;min-width:120px">' + esc(p.campi.committente || 'PiMUS') + '</b><button class="btn sm" data-act="word">Scarica PiMUS Word</button><button class="btn sec2 sm" data-act="dup">Duplica</button><button class="btn sec2 sm" data-act="del">Elimina</button></div>';
  h += '<datalist id="nn">' + nomi().map(function (n) { return '<option value="' + esc(n) + '">'; }).join('') + '</datalist>' + sezioneSquadra(p);
  GRUPPI.forEach(function (g) { h += '<details class="box" open style="padding:0"><summary style="cursor:pointer;padding:13px 14px;font-weight:700;font-size:16px">' + g.t + '</summary><div style="padding:0 14px 8px"><div class="fgrid">' + g.f.map(function (f) { return inp(f[0], f[1], p.campi[f[0]] || '', 'data-k'); }).join('') + '</div></div></details>'; });
  var att = ['montaggio', 'trasformazione', 'smontaggio'];
  h += '<details class="box" open style="padding:0"><summary style="cursor:pointer;padding:13px 14px;font-weight:700;font-size:16px">Tipo di attività</summary><div style="padding:0 14px 12px;display:flex;gap:14px;flex-wrap:wrap">' + att.map(function (a) { return '<label style="display:flex;gap:6px;align-items:center;margin:0"><input type="checkbox" style="width:auto;margin:0" data-ck="' + a + '"' + (p.campi['a_' + a] !== false ? ' checked' : '') + '>' + a.charAt(0).toUpperCase() + a.slice(1) + '</label>'; }).join('') + '</div></details>';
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
  var V = { COMUNE: (k.comune || '').toUpperCase(), COMMITTENTE: (k.committente || '').toUpperCase(), CANTIERE: (k.cantiere || '').toUpperCase(), INTERVENTO: k.intervento, CUP: k.cup, CIG: k.cig, LUOGO: k.luogo || 'Macerata', DATA: k.data,
    CONTESTO: (k.contesto || '').toUpperCase(), OPERA: (k.opera || '').toUpperCase(), EMAIL: d.email, IMPRESA: d.impresa, DATORE: d.datore, SEDE_LEGALE: d.sede_legale, SEDE_OP: d.sede_op, TEL: d.tel, FAX: d.fax, CCIAA: d.cciaa, CCNL: d.ccnl, INAIL: d.inail, INPS: d.inps, CASSA: d.cassa,
    MARCA: (k.marca || '').toUpperCase(), MODELLO: (k.modello || '').toUpperCase(), TIPOLOGIA: k.tipologia || 'Ponteggio metallico fisso a telai prefabbricati, eseguito sul perimetro del fabbricato oggetto di intervento di manutenzione straordinaria',
    REV_DATA: k.rev_data, REV_DESC: k.rev_desc, AUTORIZZAZIONE: k.autorizzazione || 'Allegata', DISEGNO: k.disegno || 'Allegato', PROGETTO: k.progetto || 'Non previsto', MONT: attiv('montaggio', 'SI'), TRAS: attiv('trasformazione', 'SI – se necessario'), SMONT: attiv('smontaggio', 'SI') };
  return Promise.all([libro('https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js', function () { return window.JSZip; }), fetch('pimus_modello.docx?v=' + Date.now()).then(function (r) { if (!r.ok) throw new Error('modello'); return r.arrayBuffer(); })]).then(function (v) {
    return window.JSZip.loadAsync(v[1]);
  }).then(function (z) {
    return z.file('word/document.xml').async('string').then(function (x) {
      x = x.replace(/<w:tr [^>]*>(?:(?!<\/w:tr>).)*?\{\{SQ_NOME\}\}.*?<\/w:tr>/s, function (tr) {
        return (sq.length ? sq : [{ nome: '', ruolo: '' }]).map(function (s) { return tr.replace('{{SQ_NOME}}', xe(String(s.nome).toUpperCase())).replace('{{SQ_RUOLO}}', xe(s.ruolo)); }).join('');
      });
      var nt = String(p.note || '').trim();
      var box = function (i, n, inner) { var br = ['top', 'left', 'bottom', 'right'].map(function (l) { return '<w:' + l + ' w:val="single" w:sz="12" w:space="4" w:color="F28C00"/>'; }).join(''); return '<w:p><w:pPr><w:keepNext/><w:pBdr>' + br + '</w:pBdr><w:shd w:val="clear" w:color="auto" w:fill="FFF1D6"/><w:spacing w:before="' + (i ? 0 : 240) + '" w:after="0"/><w:ind w:left="120" w:right="120"/></w:pPr>' + inner + '</w:p>'; };
      x = x.replace(/<w:p>(?:(?!<\/w:p>).)*?\{\{NOTE\}\}.*?<\/w:p>/s, function () { if (!nt) return ''; var R = nt.split(/\r?\n/).filter(Boolean); return box(0, 0, '<w:r><w:rPr><w:b/><w:color w:val="0F2A4F"/><w:sz w:val="24"/></w:rPr><w:t>NOTE</w:t></w:r>') + R.map(function (r, i) { return box(1, i, '<w:r><w:t xml:space="preserve">' + xe(r) + '</w:t></w:r>'); }).join(''); });
      x = x.replace(/\{\{([A-Z_]+)\}\}/g, function (m, n) { return xe(V[n] == null ? '' : V[n]); });
      return (paginePiMUS(p).length ? aggiungiAttestati(z, x, paginePiMUS(p)) : Promise.resolve(x)).then(function (xx) { z.file('word/document.xml', xx); return z.generateAsync({ type: 'blob', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' }); });
    });
  }).then(function (b) {
    var u = URL.createObjectURL(b), a = document.createElement('a'); a.href = u; a.download = 'PiMUS - ' + String(k.committente || 'cantiere').replace(/[^A-Za-z0-9À-ÿ ]+/g, ' ').trim() + '.docx'; document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(u); a.remove(); }, 4000); toast('PiMUS scaricato');
  }).catch(function (e) { toast('Errore: ' + (e.message === 'rete' ? 'serve internet' : e.message)); });
}

/* ---------- attestati fissi: PDF e pagine-immagine nel Word ---------- */
function creaAttestatiPdf() {
  var p = cur(), pg = paginePiMUS(p); if (!pg.length) { toast('Nessun attestato selezionato'); return; } toast('Preparo il PDF…');
  Promise.all([libro('https://cdnjs.cloudflare.com/ajax/libs/pdf-lib/1.17.1/pdf-lib.min.js', function () { return window.PDFLib; }), fetch('pimus_attestati.pdf?v=' + Date.now()).then(function (r) { if (!r.ok) throw new Error('x'); return r.arrayBuffer(); })]).then(function (v) {
    return Promise.all([window.PDFLib.PDFDocument.load(v[1]), window.PDFLib.PDFDocument.create()]).then(function (d) {
      return d[1].copyPages(d[0], pg.map(function (n) { return n - 1; })).then(function (pp) { pp.forEach(function (x) { d[1].addPage(x); }); return d[1].save(); });
    });
  }).then(function (u8) {
    var u = URL.createObjectURL(new Blob([u8], { type: 'application/pdf' })), a = document.createElement('a'); a.href = u; a.download = 'Attestati formazione - ' + String(p.campi.committente || 'cantiere').replace(/[^A-Za-z0-9À-ÿ ]+/g, ' ').trim() + '.pdf'; document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(u); a.remove(); }, 4000); toast('Attestati scaricati');
  }).catch(function () { toast('Serve la connessione a internet'); });
}
function aggiungiAttestati(z, x, pagine) {
  var seq = Promise.resolve(), rel = '', par = '', ct;
  pagine.forEach(function (pg, i) { i = i + 1;
    var n = (pg < 10 ? '0' : '') + pg, id = 'rIdAtt' + i;
    seq = seq.then(function () { return fetch('pimus_att/a-' + n + '.jpg').then(function (r) { if (!r.ok) throw new Error('attestati'); return r.arrayBuffer(); }); }).then(function (ab) {
      z.file('word/media/att' + i + '.jpg', ab);
      rel += '<Relationship Id="' + id + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/att' + i + '.jpg"/>';
      par += '<w:p><w:pPr><w:pageBreakBefore/><w:spacing w:before="0" w:after="0"/><w:jc w:val="center"/></w:pPr><w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="5969000" cy="8473440"/><wp:docPr id="' + (9000 + i) + '" name="Attestato ' + i + '"/><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="' + (9000 + i) + '" name="att' + i + '.jpg"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="' + id + '"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="5969000" cy="8473440"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>';
    });
  });
  return seq.then(function () {
    var k = x.lastIndexOf('<w:sectPr'); x = x.slice(0, k) + par + x.slice(k);
    return z.file('word/_rels/document.xml.rels').async('string').then(function (r) { z.file('word/_rels/document.xml.rels', r.replace('</Relationships>', rel + '</Relationships>')); return z.file('[Content_Types].xml').async('string'); })
      .then(function (c) { if (!/Extension="jpg"/i.test(c)) c = c.replace('<Override', '<Default Extension="jpg" ContentType="image/jpeg"/><Override'); z.file('[Content_Types].xml', c); return x; });
  });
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
  else if (t.dataset.s != null && t.dataset.s !== '') { p.squadra[+t.dataset.s][t.dataset.f] = t.value; }
  else if (t.dataset.n) p.note = t.value; else return;
  save();
});
document.addEventListener('change', function (e) {
  var t = e.target, p = cur(); if (!p || ui.v !== 'scheda') return;
  if (t.dataset.tw) { var q = inSq(p, t.dataset.tw); if (t.checked && !q) p.squadra.push({ nome: t.dataset.tw, ruolo: CAT.filter(function (c) { return c.w === t.dataset.tw; })[0].r }); else if (!t.checked && q) p.squadra.splice(p.squadra.indexOf(q), 1); save(); scheda(); return; }
  if (t.dataset.w) { inSq(p, t.dataset.w).ruolo = t.value; save(); scheda(); return; }
  if (t.dataset.at) { p.att[t.dataset.at] = t.checked; save(); scheda(); return; }
  if (t.dataset.ck) { p.campi['a_' + t.dataset.ck] = t.checked; save(); } else if (t.dataset.f === 'ruolo') { p.squadra[+t.dataset.s].ruolo = t.value; save(); }
});
window.addEventListener('storage', function (e) { if (e.key === KEY) { load(); if (ui.v === 'lista') render(); } });
load(); render();
if ('serviceWorker' in navigator && location.protocol.indexOf('http') === 0) navigator.serviceWorker.register('sw.js').catch(function () { });
})();
