/* Cantieri – anagrafica di tutti i cantieri: codici (CUP, CIG, CNCE...), committente, figure, importi, imprese. */
(function () {
'use strict';
var KEY = 'cantieri_v1';
var STATI = ['Da iniziare', 'In corso', 'Sospeso', 'Ultimato', 'Chiuso'];
var GRUPPI = [
  { id: 'gen', t: 'Dati generali', f: [
    ['nome', 'Denominazione del cantiere', 'text', 1], ['indirizzo', 'Indirizzo / località', 'text'], ['comune', 'Comune', 'text'], ['provincia', 'Provincia', 'text'],
    ['committente', 'Committente', 'text'], ['cf_committente', 'Codice fiscale / P.IVA committente', 'text'],
    ['descrizione', 'Descrizione dei lavori', 'area'], ['stato', 'Stato', 'stato'],
    ['data_inizio', 'Data inizio lavori', 'date'], ['data_fine', 'Data fine prevista', 'date'], ['durata', 'Durata (giorni)', 'text'] ] },
  { id: 'cod', t: 'Codici e pratiche', f: [
    ['cup', 'CUP', 'cod'], ['cig', 'CIG', 'cod'], ['cnce', 'Codice cantiere CNCE', 'cod'], ['titolo', 'Titolo abilitativo (permesso, SCIA, decreto…)', 'text'],
    ['pratica', 'N. pratica / protocollo', 'text'], ['notifica', 'Notifica preliminare ASL: protocollo', 'text'], ['notifica_data', 'Notifica preliminare: data', 'date'],
    ['contratto', 'Contratto / ordine: numero e data', 'text'], ['polizza', 'Polizza CAR / RC (compagnia e numero)', 'text'],
    ['asl', 'ASL / Ispettorato competente', 'text'], ['cassa_edile', 'Cassa Edile (codice)', 'text'] ] },
  { id: 'eco', t: 'Importi', f: [
    ['importo_lavori', 'Importo lavori (€)', 'text'], ['oneri', 'Oneri della sicurezza (€)', 'text'], ['importo_contratto', 'Importo di contratto (€)', 'text'],
    ['ribasso', 'Ribasso (%)', 'text'], ['soa', 'Categoria SOA', 'text'], ['contributo', 'Contributo / finanziamento', 'text'], ['sal', 'SAL e pagamenti', 'area'] ] },
  { id: 'fig', t: 'Figure del cantiere', f: [
    ['rup', 'RUP', 'text'], ['resp_lavori', 'Responsabile dei lavori', 'text'], ['progettista', 'Progettista', 'text'], ['dl', 'Direttore dei lavori', 'text'],
    ['csp', 'Coordinatore sicurezza in progettazione (CSP)', 'text'], ['cse', 'Coordinatore sicurezza in esecuzione (CSE)', 'text'],
    ['collaudatore', 'Collaudatore', 'text'], ['capocantiere', 'Capocantiere / preposto', 'text'], ['dt', 'Direttore tecnico di cantiere', 'text'] ] }
];
var ui = { v: 'lista', id: null, q: '', st: '' };
var D = { cantieri: [] };

function $(s, r) { return (r || document).querySelector(s); }
function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function uid() { return 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
var toastT; function toast(m) { var t = $('#toast'); t.textContent = m; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(function () { t.hidden = true; }, 2400); }
function load() { try { var d = JSON.parse(localStorage.getItem(KEY)); if (d && Array.isArray(d.cantieri)) D = d; } catch (e) { } D.cantieri.forEach(function (c) { c.campi = c.campi || {}; c.imprese = c.imprese || []; c.extra = c.extra || []; }); }
function save() { try { localStorage.setItem(KEY, JSON.stringify(D)); } catch (e) { toast('Spazio pieno: non riesco a salvare'); } }
function cur() { return D.cantieri.filter(function (c) { return c.id === ui.id; })[0]; }
function fmtData(s) { var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || ''); return m ? m[3] + '/' + m[2] + '/' + m[1] : ''; }
function stCls(s) { return s === 'In corso' ? 'st-ok' : s === 'Sospeso' ? 'st-urgente' : s === 'Da iniziare' ? 'st-prossimo' : ''; }

/* ---------- elenco ---------- */
function vistaLista() {
  var q = ui.q.trim().toLowerCase(), L = D.cantieri.filter(function (c) {
    if (ui.st && (c.campi.stato || 'In corso') !== ui.st) return false;
    if (!q) return true; return JSON.stringify([c.campi, c.imprese, c.extra]).toLowerCase().indexOf(q) >= 0;
  });
  var h = '<div style="display:flex;gap:8px;margin-bottom:10px"><input id="q" type="search" placeholder="Cerca (nome, CUP, CIG, committente, impresa…)" value="' + esc(ui.q) + '" style="margin:0;flex:1"><button class="btn" data-act="nuovo">+ Nuovo</button></div>' +
    '<div class="chips"><span class="chip' + (ui.st ? '' : ' on') + '" data-act="fst" data-v="">Tutti (' + D.cantieri.length + ')</span>' + STATI.map(function (s) { var n = D.cantieri.filter(function (c) { return (c.campi.stato || 'In corso') === s; }).length; return n || ui.st === s ? '<span class="chip' + (ui.st === s ? ' on' : '') + '" data-act="fst" data-v="' + s + '">' + s + ' (' + n + ')</span>' : ''; }).join('') + '</div>';
  if (!L.length) h += '<div class="box"><p class="muted">' + (D.cantieri.length ? 'Nessun cantiere trovato.' : 'Nessun cantiere. Premi «+ Nuovo» per aggiungere il primo.') + '</p></div>';
  else h += '<div class="list">' + L.map(function (c) {
    var k = c.campi, st = k.stato || 'In corso', cod = [k.cup && 'CUP ' + k.cup, k.cig && 'CIG ' + k.cig, k.cnce && 'CNCE ' + k.cnce].filter(Boolean).join(' · ');
    return '<div class="row ' + stCls(st) + '" data-act="apri" data-v="' + c.id + '" style="cursor:pointer"><span class="bar"></span><div style="flex:1;min-width:0"><b>' + esc(k.nome || 'Cantiere senza nome') + '</b><div class="muted small">' + esc([k.committente, [k.indirizzo, k.comune].filter(Boolean).join(', ')].filter(Boolean).join(' – ')) + '</div>' + (cod ? '<div class="small" style="color:#9db7ff">' + esc(cod) + '</div>' : '') + '</div><span class="chip on" style="background:transparent;border-color:var(--line);color:var(--mut)">' + esc(st) + '</span></div>';
  }).join('') + '</div>';
  $('#main').innerHTML = h;
  $('#q').addEventListener('input', function () { ui.q = this.value; var p = this.selectionStart; vistaLista(); var i = $('#q'); i.focus(); try { i.setSelectionRange(p, p); } catch (e) { } });
}

/* ---------- scheda ---------- */
function campo(c, f) {
  var k = f[0], v = c.campi[k] || '', t = f[2], lab = esc(f[1]);
  if (t === 'area') return '<label>' + lab + '<textarea rows="3" data-k="' + k + '">' + esc(v) + '</textarea></label>';
  if (t === 'stato') return '<label>' + lab + '<select data-k="' + k + '">' + STATI.map(function (s) { return '<option' + (s === (v || 'In corso') ? ' selected' : '') + '>' + s + '</option>'; }).join('') + '</select></label>';
  if (t === 'date') return '<label>' + lab + '<input type="date" data-k="' + k + '" value="' + esc(v) + '"></label>';
  if (t === 'cod') return '<label>' + lab + '<div style="display:flex;gap:6px;align-items:center"><input data-k="' + k + '" value="' + esc(v) + '" autocomplete="off" style="margin:0;text-transform:uppercase"><button type="button" class="btn sm sec2" data-act="copia" data-v="' + k + '">Copia</button></div></label>';
  return '<label>' + lab + '<input data-k="' + k + '" value="' + esc(v) + '" autocomplete="off"></label>';
}
function vistaScheda() {
  var c = cur(); if (!c) { ui.v = 'lista'; return vistaLista(); }
  var h = '<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:12px"><button class="btn sec2 sm" data-act="lista">&larr; Elenco</button><b style="flex:1;font-size:18px;min-width:120px">' + esc(c.campi.nome || 'Cantiere senza nome') + '</b><button class="btn sec2 sm" data-act="riepilogo">Copia riepilogo</button><button class="btn sec2 sm" data-act="c-pdf">PDF</button><button class="btn sec2 sm" data-act="c-word">Word</button><button class="btn dng sm" data-act="elimina">Elimina</button></div>';
  GRUPPI.forEach(function (g) {
    var due = g.f.some(function (f) { return f[2] !== 'area' && f[3]; });
    h += '<details class="box" open style="padding:0"><summary style="cursor:pointer;padding:13px 14px;font-weight:700;font-size:16px">' + g.t + '</summary><div style="padding:0 14px 6px"><div class="fgrid">' + g.f.map(function (f) { return f[2] === 'area' || f[0] === 'nome' || f[0] === 'indirizzo' || f[0] === 'committente' || f[0] === 'titolo' || f[0] === 'contratto' || f[0] === 'polizza' || f[0] === 'asl' ? '<div style="grid-column:1/-1">' + campo(c, f) + '</div>' : campo(c, f); }).join('') + '</div></div></details>';
  });
  h += '<details class="box" open style="padding:0"><summary style="cursor:pointer;padding:13px 14px;font-weight:700;font-size:16px">Imprese e subappaltatori (' + c.imprese.length + ')</summary><div style="padding:0 14px 12px">' +
    c.imprese.map(function (im, i) { return '<div style="border:1px solid var(--line);border-radius:10px;padding:10px;margin-bottom:8px"><div class="fgrid"><label>Impresa<input data-r="imprese" data-i="' + i + '" data-f="nome" value="' + esc(im.nome) + '"></label><label>Importo (€)<input data-r="imprese" data-i="' + i + '" data-f="importo" value="' + esc(im.importo) + '"></label></div><label>Lavori<input data-r="imprese" data-i="' + i + '" data-f="lavori" value="' + esc(im.lavori) + '"></label><label>Note (contratto, DURC, referente…)<input data-r="imprese" data-i="' + i + '" data-f="note" value="' + esc(im.note) + '"></label><button class="btn dng sm" data-act="rimuovi" data-r="imprese" data-i="' + i + '">Togli</button></div>'; }).join('') +
    '<button class="btn sec2 sm" data-act="aggiungi" data-r="imprese">+ Aggiungi impresa</button></div></details>';
  h += '<details class="box" open style="padding:0"><summary style="cursor:pointer;padding:13px 14px;font-weight:700;font-size:16px">Altri dati (campi tuoi)</summary><div style="padding:0 14px 12px">' +
    c.extra.map(function (x, i) { return '<div class="fgrid" style="align-items:end"><label>Etichetta<input data-r="extra" data-i="' + i + '" data-f="k" value="' + esc(x.k) + '" placeholder="Es. Codice univoco"></label><label>Valore<div style="display:flex;gap:6px"><input data-r="extra" data-i="' + i + '" data-f="v" value="' + esc(x.v) + '" style="margin:0"><button class="btn dng sm" data-act="rimuovi" data-r="extra" data-i="' + i + '">X</button></div></label></div>'; }).join('') +
    '<button class="btn sec2 sm" data-act="aggiungi" data-r="extra">+ Aggiungi campo</button></div></details>';
  h += '<div class="box"><label>Note<textarea rows="4" data-n="1">' + esc(c.note || '') + '</textarea></label></div>';
  $('#main').innerHTML = h;
}
function render() { if (ui.v === 'scheda') vistaScheda(); else vistaLista(); }

/* ---------- azioni ---------- */
function riepilogo(c) {
  var o = [(c.campi.nome || 'Cantiere').toUpperCase()];
  GRUPPI.forEach(function (g) { var r = g.f.map(function (f) { var v = c.campi[f[0]]; if (f[2] === 'date') v = fmtData(v); return v ? f[1] + ': ' + v : ''; }).filter(Boolean); if (r.length) o.push('', g.t.toUpperCase()), r.forEach(function (x) { o.push(x); }); });
  if (c.imprese.length) { o.push('', 'IMPRESE'); c.imprese.forEach(function (i) { o.push([i.nome, i.lavori, i.importo && i.importo + ' €', i.note].filter(Boolean).join(' - ')); }); }
  if (c.extra.length) { o.push('', 'ALTRI DATI'); c.extra.forEach(function (x) { if (x.k || x.v) o.push(x.k + ': ' + x.v); }); }
  if (c.note) o.push('', 'NOTE', c.note);
  return o.join('\n');
}
/* dati compilati: solo i campi con un valore */
function sezioni(c) {
  var o = [];
  GRUPPI.forEach(function (g) { var r = g.f.map(function (f) { var v = c.campi[f[0]]; if (f[2] === 'date') v = fmtData(v); return v && String(v).trim() ? [f[1], String(v).trim()] : null; }).filter(Boolean); if (r.length) o.push({ t: g.t, r: r }); });
  var im = (c.imprese || []).filter(function (i) { return i.nome || i.lavori || i.importo || i.note; }).map(function (i) { return [i.nome || '-', [i.lavori, i.importo && i.importo + ' €', i.note].filter(Boolean).join(' · ')]; }); if (im.length) o.push({ t: 'Imprese', r: im });
  var ex = (c.extra || []).filter(function (x) { return x.k || x.v; }).map(function (x) { return [x.k || '-', x.v || '']; }); if (ex.length) o.push({ t: 'Altri dati', r: ex });
  if (c.note && c.note.trim()) o.push({ t: 'Note', r: [['', c.note.trim()]] });
  return o;
}
function nomeFile(c, ext) { return 'Cantiere - ' + String(c.campi.nome || 'senza nome').replace(/[^A-Za-z0-9À-ÿ ]+/g, ' ').replace(/\s+/g, ' ').trim() + '.' + ext; }
function libro(url, test) { if (test()) return Promise.resolve(); return new Promise(function (ok, ko) { var t = document.createElement('script'); t.src = url; t.onload = ok; t.onerror = function () { ko(new Error('rete')); }; document.head.appendChild(t); }); }
function scaricaBlob(blob, nome) { var u = URL.createObjectURL(blob), a = document.createElement('a'); a.href = u; a.download = nome; document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(u); a.remove(); }, 4000); }
function creaPdf() {
  var c = cur(), S = sezioni(c); if (!S.length) { toast('Non ci sono dati compilati'); return; } toast('Preparo il PDF…');
  libro('https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js', function () { return window.jspdf; }).then(function () {
    var pdf = new window.jspdf.jsPDF({ unit: 'mm', format: 'a4', compress: true }), L = 15, R = 195, y = 0, NAVY = [18, 38, 76];
    var t = function (s) { return String(s == null ? '' : s).replace(/[^\x20-\x7e\xa0-\xff€\n]/g, function (ch) { return ({ '–': '-', '—': '-', '’': "'", '‘': "'", '“': '"', '”': '"', '·': '-' })[ch] || ''; }); };
    var nuova = function (h) { if (y + h > 285) { pdf.addPage(); y = 16; } };
    pdf.setFillColor(NAVY[0], NAVY[1], NAVY[2]); pdf.rect(0, 0, 210, 28, 'F'); pdf.setTextColor(255, 255, 255); pdf.setFont('helvetica', 'bold'); pdf.setFontSize(16); pdf.text(t(c.campi.nome || 'Cantiere senza nome'), L, 13, { maxWidth: 140 });
    pdf.setFont('helvetica', 'normal'); pdf.setFontSize(9.5); pdf.text('Edilizia Crocioni S.N.C. - scheda cantiere', L, 22); pdf.text(new Date().toLocaleDateString('it-IT'), R, 22, { align: 'right' }); y = 38;
    S.forEach(function (sz) {
      nuova(16); pdf.setFillColor(NAVY[0], NAVY[1], NAVY[2]); pdf.rect(L, y - 5, R - L, 7, 'F'); pdf.setTextColor(255, 255, 255); pdf.setFont('helvetica', 'bold'); pdf.setFontSize(10.5); pdf.text(t(sz.t).toUpperCase(), L + 2, y); y += 7;
      sz.r.forEach(function (r, q) {
        var lab = t(r[0]), val = pdf.splitTextToSize(t(r[1]), lab ? 105 : R - L - 4), h = Math.max(6.5, val.length * 5 + 2);
        nuova(h); if (q % 2 === 0) { pdf.setFillColor(238, 242, 251); pdf.rect(L, y - 4.5, R - L, h, 'F'); }
        pdf.setFont('helvetica', 'normal'); pdf.setFontSize(9); pdf.setTextColor(90, 100, 125); if (lab) pdf.text(lab, L + 2, y, { maxWidth: 68 });
        pdf.setFont('helvetica', 'bold'); pdf.setFontSize(10); pdf.setTextColor(20, 25, 45); pdf.text(val, lab ? 88 : L + 2, y); y += h;
      }); y += 5;
    });
    pdf.save(nomeFile(c, 'pdf')); toast('PDF scaricato');
  }).catch(function () { toast('Per creare il PDF serve la connessione internet'); });
}
function creaWord() {
  var c = cur(), S = sezioni(c); if (!S.length) { toast('Non ci sono dati compilati'); return; } toast('Preparo il file Word…');
  libro('https://cdn.jsdelivr.net/npm/docx@8.5.0/build/index.umd.js', function () { return window.docx; }).then(function () {
    var X = window.docx, kids = [], nb = { style: X.BorderStyle.SINGLE, size: 2, color: 'D5DCEB' };
    kids.push(new X.Paragraph({ children: [new X.TextRun({ text: c.campi.nome || 'Cantiere senza nome', bold: true, size: 36, color: '12264C' })], spacing: { after: 60 } }));
    kids.push(new X.Paragraph({ children: [new X.TextRun({ text: 'Edilizia Crocioni S.N.C. - scheda cantiere - ' + new Date().toLocaleDateString('it-IT'), size: 18, color: '5A6482' })], spacing: { after: 200 } }));
    S.forEach(function (sz) {
      kids.push(new X.Paragraph({ children: [new X.TextRun({ text: sz.t.toUpperCase(), bold: true, size: 22, color: 'FFFFFF' })], shading: { type: X.ShadingType.CLEAR, fill: '12264C', color: 'auto' }, spacing: { before: 200, after: 80 } }));
      if (sz.r.length === 1 && !sz.r[0][0]) { kids.push(new X.Paragraph({ children: [new X.TextRun({ text: sz.r[0][1], size: 21 })] })); return; }
      kids.push(new X.Table({ width: { size: 100, type: X.WidthType.PERCENTAGE }, columnWidths: [3600, 5800], rows: sz.r.map(function (r, q) {
        var sh = q % 2 === 0 ? { type: X.ShadingType.CLEAR, fill: 'EEF2FB', color: 'auto' } : undefined, b = { top: nb, bottom: nb, left: nb, right: nb };
        return new X.TableRow({ children: [
          new X.TableCell({ width: { size: 3600, type: X.WidthType.DXA }, shading: sh, borders: b, children: [new X.Paragraph({ children: [new X.TextRun({ text: r[0], size: 19, color: '5A6482' })] })] }),
          new X.TableCell({ width: { size: 5800, type: X.WidthType.DXA }, shading: sh, borders: b, children: String(r[1]).split('\n').map(function (ln) { return new X.Paragraph({ children: [new X.TextRun({ text: ln, bold: true, size: 21 })] }); }) })] });
      }) }));
    });
    var doc = new X.Document({ sections: [{ properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 900, bottom: 900, left: 1200, right: 1200 } } }, children: kids }] });
    return X.Packer.toBlob(doc).then(function (b) { scaricaBlob(b, nomeFile(c, 'docx')); toast('Word scaricato'); });
  }).catch(function () { toast('Per creare il file Word serve la connessione internet'); });
}
function conferma(msg, ok) {
  window.confermaPass(msg, ok, 'Sì, elimina');
}
var A = {
  nuovo: function () { var c = { id: uid(), creato: Date.now(), campi: { stato: 'In corso' }, imprese: [], extra: [], note: '' }; D.cantieri.unshift(c); save(); ui.id = c.id; ui.v = 'scheda'; render(); window.scrollTo(0, 0); var n = $('[data-k=nome]'); if (n) n.focus(); },
  apri: function (d) { ui.id = d.v; ui.v = 'scheda'; render(); window.scrollTo(0, 0); },
  lista: function () { ui.v = 'lista'; render(); },
  fst: function (d) { ui.st = d.v; vistaLista(); },
  'c-pdf': function () { creaPdf(); },
  'c-word': function () { creaWord(); },
  copia: function (d) { var c = cur(), v = (c.campi[d.v] || '').trim(); if (!v) return toast('Campo vuoto'); if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(v).then(function () { toast('Copiato: ' + v); }, function () { toast(v); }); else toast(v); },
  riepilogo: function () { var t = riepilogo(cur()); if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(function () { toast('Riepilogo copiato'); }, function () { toast('Non riesco a copiare'); }); else toast('Copia non disponibile'); },
  aggiungi: function (d) { var c = cur(); c[d.r].push(d.r === 'imprese' ? { nome: '', lavori: '', importo: '', note: '' } : { k: '', v: '' }); save(); vistaScheda(); var l = $$('[data-r=' + d.r + '][data-i="' + (c[d.r].length - 1) + '"]'); if (l[0]) l[0].focus(); },
  rimuovi: function (d) { var c = cur(); c[d.r].splice(+d.i, 1); save(); vistaScheda(); },
  elimina: function () { var c = cur(); conferma('Eliminare il cantiere «' + (c.campi.nome || 'senza nome') + '»?', function () { D.cantieri = D.cantieri.filter(function (x) { return x.id !== c.id; }); save(); ui.v = 'lista'; render(); toast('Cantiere eliminato'); }); },
  chiudi: function () { $('#modal').hidden = true; },
  si: function () { $('#modal').hidden = true; if (ui.ok) ui.ok(); }
};
document.addEventListener('click', function (e) {
  var t = e.target.closest('[data-act]'); if (!t || !A[t.dataset.act]) return;
  if (t.tagName === 'BUTTON' && t.type !== 'button') e.preventDefault(); A[t.dataset.act](t.dataset);
});
document.addEventListener('input', function (e) {
  var t = e.target, c = cur(); if (!c || ui.v !== 'scheda') return;
  if (t.dataset.k) { c.campi[t.dataset.k] = t.value; if (t.dataset.k === 'nome') { var b = $('b[style*="font-size:18px"]'); if (b) b.textContent = t.value || 'Cantiere senza nome'; } }
  else if (t.dataset.r) c[t.dataset.r][+t.dataset.i][t.dataset.f] = t.value;
  else if (t.dataset.n) c.note = t.value; else return;
  save();
});
document.addEventListener('change', function (e) { var t = e.target; if (t.dataset && t.dataset.k === 'stato') { cur().campi.stato = t.value; save(); } });
window.addEventListener('storage', function (e) { if (e.key === KEY) { load(); if (ui.v === 'lista') render(); } });
load();
var hv = /#c=(.+)$/.exec(location.hash || ''); if (hv && D.cantieri.some(function (c) { return c.id === hv[1]; })) { ui.id = hv[1]; ui.v = 'scheda'; }
render();
if ('serviceWorker' in navigator && location.protocol.indexOf('http') === 0) navigator.serviceWorker.register('sw.js').catch(function () { });
})();
