/* Contatore DURC di congruità: importo lavori, % manodopera prevista, giornate lavorate (mese per mese, anche lette dai PDF) e manodopera maturata. */
(function () {
'use strict';
var KEY = 'durc_v1', D = { cantieri: [] }, ui = { v: 'lista', id: null, pdf: null };
function $(s) { return document.querySelector(s); }
function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function uid() { return 'd' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5); }
var tt; function toast(m) { var t = $('#toast'); t.textContent = m; t.hidden = false; clearTimeout(tt); tt = setTimeout(function () { t.hidden = true; }, 2600); }
function load() { try { var d = JSON.parse(localStorage.getItem(KEY)); D = d && Array.isArray(d.cantieri) ? d : { cantieri: [] }; } catch (e) { D = { cantieri: [] }; } }
function save() { try { localStorage.setItem(KEY, JSON.stringify(D)); } catch (e) { toast('Non riesco a salvare'); } }
/* numeri all'italiana: 1.234,50 oppure 1234.5 */
function num(s) { if (typeof s === 'number') return s; s = String(s == null ? '' : s).replace(/[€\s]/g, ''); if (!s) return 0; if (s.indexOf(',') >= 0) s = s.replace(/\./g, '').replace(',', '.'); else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, ''); var n = parseFloat(s); return isNaN(n) ? 0 : n; }
function eur(n) { return n.toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' €'; }
function dec(n, d) { return n.toLocaleString('it-IT', { minimumFractionDigits: 0, maximumFractionDigits: d == null ? 2 : d }); }
function cur() { return D.cantieri.filter(function (c) { return c.id === ui.id; })[0]; }
function mesiTxt(m) { var p = (m || '').split('-'); var N = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre']; return p.length === 2 ? N[+p[1] - 1] + ' ' + p[0] : m; }
function cantieriApp() { try { var c = JSON.parse(localStorage.getItem('cantieri_v1')); return c && Array.isArray(c.cantieri) ? c.cantieri : []; } catch (e) { return []; } }

/* ---- calcoli ---- */
function calc(c) {
  var imp = num(c.importo), perc = num(c.perc), min = num(c.min), cg = num(c.costo_gg);
  var gg = (c.mesi || []).reduce(function (t, m) { return t + num(m.giorn); }, 0);
  var prev = imp * perc / 100, minimo = imp * min / 100, mat = gg * cg;
  return { imp: imp, perc: perc, min: min, cg: cg, gg: gg, prev: prev, minimo: minimo, mat: mat, raggiunta: imp ? mat / imp * 100 : 0, manca: Math.max(0, prev - mat), ggManca: cg ? Math.max(0, prev - mat) / cg : null, oltre: Math.max(0, mat - prev), ggOltre: cg ? Math.max(0, mat - prev) / cg : null };
}
function barra(v, tot) {
  var r = tot > 0 ? v / tot : 0, p = Math.min(100, Math.round(r * 100));
  var bg = 'linear-gradient(90deg,#ff5a5f,#ff8a1a 35%,#f5c518 65%,#2ecc8f)';
  return '<div style="height:14px;border-radius:7px;background:rgba(255,255,255,.1);overflow:hidden;margin:6px 0"><div style="height:100%;width:' + p + '%;background:' + bg + (p ? ';background-size:' + Math.round(10000 / p) + '% 100%' : '') + ';transition:width .4s"></div></div>';
}

/* ---- viste ---- */
function render() { if (ui.v === 'scheda' && cur()) vistaScheda(); else { ui.v = 'lista'; vistaLista(); } }
function vistaLista() {
  var h = '<div style="display:flex;gap:8px;margin-bottom:12px"><button class="btn" data-act="nuovo">+ Nuovo conteggio</button></div>';
  if (!D.cantieri.length) h += '<div class="box"><p class="muted">Nessun conteggio. Premi «+ Nuovo conteggio»: scrivi importo lavori e percentuale di manodopera, poi aggiungi le giornate di ogni mese.</p></div>';
  else h += '<div class="list">' + D.cantieri.map(function (c) { var k = calc(c); return '<div class="row" style="cursor:pointer" data-act="apri" data-v="' + c.id + '"><span class="bar" style="background:#b07cff"></span><div style="flex:1;min-width:0"><b>' + esc(c.nome || 'Senza nome') + '</b><div class="muted small">Lavori ' + eur(k.imp) + ' · manodopera prevista ' + eur(k.prev) + '</div>' + barra(k.mat, k.prev) + '<div class="small" style="color:#c9a8ff">' + dec(k.gg) + ' giornate · maturata ' + eur(k.mat) + '</div>' + (k.prev > 0 && k.mat > k.prev ? '<div class="small" style="color:#2ecc8f"><b>Superata di ' + eur(k.oltre) + (k.ggOltre != null ? ' (' + dec(k.ggOltre, 1) + ' giornate)' : '') + '</b></div>' : '') + '</div></div>'; }).join('') + '</div>';
  $('#main').innerHTML = h;
}
function vistaScheda() {
  var c = cur(), k = calc(c), fi = function (kk, lab, ph, type) { return '<label>' + lab + '<input data-k="' + kk + '" value="' + esc(c[kk] || '') + '"' + (ph ? ' placeholder="' + ph + '"' : '') + ' inputmode="' + (type || 'decimal') + '" autocomplete="off"></label>'; };
  var app = cantieriApp();
  var h = '<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:12px"><button class="btn sec2 sm" data-act="lista">&larr; Elenco</button><b id="tit" style="flex:1;font-size:18px;min-width:120px">' + esc(c.nome || 'Senza nome') + '</b><button class="btn dng sm" data-act="elimina">Elimina</button></div>';
  h += '<div class="box"><h3 style="margin:0 0 8px">Dati del cantiere</h3>' +
    (app.length ? '<label>Prendi da «Cantieri»<select data-act-change="collega"><option value="">— scegli —</option>' + app.map(function (a) { return '<option value="' + esc(a.id) + '"' + (c.cid === a.id ? ' selected' : '') + '>' + esc((a.campi && a.campi.nome) || 'Senza nome') + '</option>'; }).join('') + '</select></label>' : '') +
    '<label>Nome<input data-k="nome" value="' + esc(c.nome || '') + '" autocomplete="off"></label>' +
    '<div class="fgrid">' + fi('importo', 'Importo lavori (€)', 'es. 100000') + fi('perc', 'Manodopera prevista (% sull\'importo)', 'es. 10') + '</div>' +
    '' + fi('costo_gg', 'Costo di una giornata (€) – formula provvisoria', 'es. 180') + '</div>';
  h += '<div class="box" id="ris">' + risultati(k) + '</div>';
  h += '<div class="box"><div style="display:flex;align-items:center;gap:8px;margin-bottom:8px"><h3 style="margin:0;flex:1">Giornate lavorate</h3><button class="btn sm" data-act="mese">+ Mese</button></div>' +
    ((c.mesi || []).length ? '<div class="list">' + c.mesi.slice().sort(function (a, b) { return a.mese < b.mese ? 1 : -1; }).map(function (m) { return '<div class="row"><span class="bar" style="background:#b07cff"></span><div style="flex:1"><b>' + esc(mesiTxt(m.mese)) + '</b><div class="muted small">' + esc(m.fonte || 'inserite a mano') + (m.note ? ' · ' + esc(m.note) : '') + '</div></div><b style="font-size:18px">' + dec(num(m.giorn)) + '</b><button class="btn sm sec2" data-act="mod-mese" data-v="' + m.id + '">Modifica</button></div>'; }).join('') + '</div>' : '<p class="muted small">Nessun mese inserito.</p>') +
    '<p style="margin:12px 0 0"><button class="btn sec2" data-act="pdf">Leggi giornate dai PDF</button></p></div>';
  $('#main').innerHTML = h;
}
function risultati(k) {
  var s = '<h3 style="margin:0 0 8px">Risultato</h3>' +
    '<div class="fgrid"><div><div class="muted small">Manodopera prevista</div><b style="font-size:20px">' + eur(k.prev) + '</b><div class="muted small">' + dec(k.perc) + '% di ' + eur(k.imp) + '</div></div>' +
    '<div><div class="muted small">Giornate totali</div><b style="font-size:20px">' + dec(k.gg) + '</b></div></div>' +
    barra(k.mat, k.prev) +
    '<div class="fgrid"><div><div class="muted small">Manodopera maturata</div><b style="font-size:20px">' + eur(k.mat) + '</b><div class="muted small">giornate × costo giornata</div></div>' +
    (k.prev > 0 && k.mat > k.prev ? '<div><div class="muted small">Superata di</div><b style="font-size:20px;color:#2ecc8f">' + eur(k.oltre) + '</b>' + (k.ggOltre != null ? '<div class="muted small" style="color:#2ecc8f">circa ' + dec(k.ggOltre, 1) + ' giornate in più</div>' : '') + '</div></div>' : '<div><div class="muted small">Ancora da maturare</div><b style="font-size:20px">' + eur(k.manca) + '</b>' + (k.ggManca != null ? '<div class="muted small">circa ' + dec(k.ggManca, 1) + ' giornate</div>' : '') + '</div></div>') +
    '<p style="margin:10px 0 0">Incidenza raggiunta: <b>' + dec(k.raggiunta) + '%</b> dell\'importo lavori</p>';
  return s;
}
function aggiornaRis() { var c = cur(); if (c && $('#ris')) $('#ris').innerHTML = risultati(calc(c)); }

/* ---- finestre ---- */
function modal(html) { var m = $('#modal'); m.innerHTML = '<div class="sheet" role="dialog" aria-modal="true">' + html + '</div>'; m.hidden = false; }
function chiudi() { var m = $('#modal'); m.hidden = true; m.innerHTML = ''; }
function oggiMese() { var d = new Date(); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2); }
function formMese(m) {
  modal('<h2>' + (m ? 'Modifica mese' : 'Nuovo mese') + '</h2><label>Mese<input type="month" id="fm-mese" value="' + esc(m ? m.mese : oggiMese()) + '"></label><label>Giornate lavorate nel cantiere<input id="fm-g" inputmode="decimal" value="' + esc(m ? m.giorn : '') + '" placeholder="es. 86,5" autocomplete="off"></label><label>Note<input id="fm-n" value="' + esc(m ? m.note || '' : '') + '" autocomplete="off"></label><div class="foot">' + (m ? '<button type="button" class="btn dng" data-act="del-mese" data-v="' + m.id + '" style="margin-right:auto">Elimina</button>' : '') + '<button type="button" class="btn sec2" data-act="chiudi">Annulla</button><button type="button" class="btn" data-act="salva-mese" data-v="' + (m ? m.id : '') + '">Salva</button></div>');
  $('#fm-g').focus();
}
function salvaMese(id, mese, giorn, note, fonte) {
  var c = cur(); c.mesi = c.mesi || []; var m = id ? c.mesi.filter(function (x) { return x.id === id; })[0] : null;
  if (!m) { m = c.mesi.filter(function (x) { return x.mese === mese; })[0]; if (!m) { m = { id: uid() }; c.mesi.push(m); } }
  m.mese = mese; m.giorn = String(giorn); m.note = note || ''; m.fonte = fonte || (m.fonte && id ? m.fonte : 'inserite a mano'); save();
}

/* ---- lettura PDF: conta le sigle ---- */
function sigleDef(c) { var o = []; String(c.sigle || '').split(/\r?\n/).forEach(function (r) { r = r.trim(); if (!r) return; var p = r.split('='); var s = p[0].trim(); if (s) o.push({ s: s, v: p.length > 1 ? num(p[1]) : 1 }); }); return o; }
function leggiPdf(file) {
  return file.arrayBuffer().then(function (ab) { return window.caricaPdfjs().then(function (lib) { return lib.getDocument({ data: new Uint8Array(ab) }).promise; }); }).then(function (doc) {
    var out = [], seq = Promise.resolve();
    for (var n = 1; n <= doc.numPages; n++) (function (n) { seq = seq.then(function () { return doc.getPage(n); }).then(function (pg) { return pg.getTextContent(); }).then(function (tc) { var y = null, line = ''; tc.items.forEach(function (it) { var yy = Math.round(it.transform[5]); if (y !== null && Math.abs(yy - y) > 3) { out.push(line); line = ''; } y = yy; line += (line ? ' ' : '') + it.str; }); if (line) out.push(line); out.push('--- pagina ' + n + ' ---'); }); })(n);
    return seq.then(function () { return out.join('\n'); });
  });
}
function contaSigle(testo, def) {
  var tok = testo.split(/[^A-Za-z0-9ÀÈÉÌÒÙàèéìòù]+/).filter(Boolean), cont = {};
  tok.forEach(function (t) { cont[t] = (cont[t] || 0) + 1; });
  var tot = 0, det = def.map(function (d) { var n = cont[d.s] || 0; tot += n * d.v; return { s: d.s, n: n, v: d.v }; });
  return { tot: tot, det: det };
}
function vistaPdf() {
  var c = cur(), p = ui.pdf || [];
  var h = '<h2>Leggi giornate dai PDF</h2><p class="muted small" style="margin-top:-6px">1) Scrivi le sigle da contare, una per riga (es. <b>P=1</b>, <b>M=0,5</b>; senza «=» vale 1). 2) Scegli i PDF. 3) Controlla i numeri e salva il mese.</p>' +
    '<label>Sigle da contare<textarea id="pd-sigle" rows="4" placeholder="P=1&#10;M=0,5" style="font-family:monospace">' + esc(c.sigle || '') + '</textarea></label>' +
    '<label>PDF<input type="file" id="pd-file" accept="application/pdf" multiple></label><div id="pd-res">' +
    p.map(function (r, i) { return '<div class="box" style="margin:8px 0"><b>' + esc(r.nome) + '</b>' + (r.err ? '<div style="color:#ff8f8f">' + esc(r.err) + '</div>' : '<div class="small">' + (r.det.length ? r.det.map(function (d) { return esc(d.s) + ' × ' + d.n; }).join(' · ') : 'nessuna sigla scritta') + '</div><div>Giornate trovate: <b>' + dec(r.tot) + '</b></div><div style="display:flex;gap:8px;align-items:end;margin-top:6px"><label style="flex:1;margin:0">Mese<input type="month" data-pm="' + i + '" value="' + esc(r.mese || oggiMese()) + '"></label><button type="button" class="btn sm" data-act="pdf-usa" data-v="' + i + '">Salva questo mese</button></div><details style="margin-top:8px"><summary class="small" style="cursor:pointer">Mostra il testo letto dal PDF</summary><textarea readonly rows="8" style="font-family:monospace;font-size:11px;width:100%">' + esc(r.testo.slice(0, 6000)) + '</textarea><button type="button" class="btn sm sec2" data-act="pdf-copia" data-v="' + i + '">Copia il testo</button></details>') + '</div>'; }).join('') + '</div>' +
    '<div class="foot"><button type="button" class="btn sec2" data-act="chiudi">Chiudi</button></div>';
  modal(h);
  $('#pd-sigle').addEventListener('input', function () { c.sigle = this.value; save(); });
  $('#pd-file').addEventListener('change', function () {
    var fl = Array.prototype.slice.call(this.files), def; c.sigle = $('#pd-sigle').value; save(); def = sigleDef(c);
    if (!fl.length) return; $('#pd-res').innerHTML = '<p class="muted">Leggo i PDF…</p>';
    var res = []; fl.reduce(function (pr, f) { return pr.then(function () { return leggiPdf(f).then(function (t) { var r = contaSigle(t, def); var m = /(20\d{2})[-_ .]?(0[1-9]|1[0-2])/.exec(f.name); res.push({ nome: f.name, testo: t, tot: r.tot, det: r.det, mese: m ? m[1] + '-' + m[2] : '' }); }, function (e) { res.push({ nome: f.name, err: 'Non riesco a leggerlo (' + (e && e.message || 'errore') + ')', testo: '', det: [], tot: 0 }); }); }); }, Promise.resolve()).then(function () { ui.pdf = res; vistaPdf(); });
  });
}
function copia(t) { if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(function () { toast('Copiato'); }, function () { toast('Copia non riuscita'); }); else toast('Copia non disponibile'); }

/* ---- azioni ---- */
var A = {
  nuovo: function () { var c = { id: uid(), nome: '', importo: '', perc: '', min: '', costo_gg: '', sigle: '', mesi: [] }; D.cantieri.unshift(c); save(); ui.id = c.id; ui.v = 'scheda'; render(); window.scrollTo(0, 0); var n = $('[data-k=nome]'); if (n) n.focus(); },
  apri: function (d) { ui.id = d.v; ui.v = 'scheda'; render(); window.scrollTo(0, 0); },
  lista: function () { ui.v = 'lista'; render(); },
  chiudi: chiudi,
  elimina: function () { var c = cur(); window.confermaPass('Eliminare il conteggio «' + (c.nome || 'senza nome') + '» con tutte le giornate?', function () { D.cantieri = D.cantieri.filter(function (x) { return x.id !== c.id; }); save(); ui.v = 'lista'; render(); toast('Eliminato'); }); },
  mese: function () { formMese(null); },
  'mod-mese': function (d) { formMese(cur().mesi.filter(function (m) { return m.id === d.v; })[0]); },
  'salva-mese': function (d) { var mese = $('#fm-mese').value, g = $('#fm-g').value; if (!mese) { toast('Scegli il mese'); return; } if (!String(g).trim()) { toast('Scrivi le giornate'); return; } salvaMese(d.v, mese, num(g), $('#fm-n').value.trim()); chiudi(); render(); toast('Salvato'); },
  'del-mese': function (d) { window.confermaPass('Eliminare questo mese?', function () { var c = cur(); c.mesi = c.mesi.filter(function (m) { return m.id !== d.v; }); save(); render(); toast('Eliminato'); }); },
  pdf: function () { ui.pdf = null; if (!window.caricaPdfjs) { toast('Lettore PDF non disponibile'); return; } vistaPdf(); },
  'pdf-usa': function (d) { var r = ui.pdf[+d.v], i = document.querySelector('[data-pm="' + d.v + '"]'); var mese = i && i.value; if (!mese) { toast('Scegli il mese'); return; } salvaMese(null, mese, r.tot, '', 'letto da ' + r.nome); render(); toast('Mese salvato: ' + dec(r.tot) + ' giornate'); },
  'pdf-copia': function (d) { copia(ui.pdf[+d.v].testo); }
};
document.addEventListener('click', function (e) { var t = e.target.closest('[data-act]'); if (!t) return; var f = A[t.dataset.act]; if (f) { e.preventDefault(); f(t.dataset); } });
document.addEventListener('input', function (e) { var t = e.target, c = cur(); if (!c || !t.dataset || !t.dataset.k) return; c[t.dataset.k] = t.value; if (t.dataset.k === 'nome') $('#tit').textContent = t.value || 'Senza nome'; save(); aggiornaRis(); });
document.addEventListener('change', function (e) {
  var t = e.target; if (t.dataset && t.dataset.actChange === 'collega') {
    var c = cur(), a = cantieriApp().filter(function (x) { return x.id === t.value; })[0]; if (!c || !a) return;
    c.cid = a.id; c.nome = (a.campi && a.campi.nome) || c.nome; if (a.campi && a.campi.importo_lavori) c.importo = a.campi.importo_lavori; save(); render(); toast('Dati presi da Cantieri');
  }
});
load(); render();
window.addEventListener('pageshow', function () { load(); if (!$('#modal').hidden) return; render(); });
})();
