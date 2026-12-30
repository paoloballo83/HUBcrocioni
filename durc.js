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
  var imp = num(c.importo), min = num(c.min), cg = num(c.costo_gg), euro = c.modo === 'euro';
  var gg = (c.mesi || []).reduce(function (t, m) { return t + num(m.giorn); }, 0);
  var perc = euro ? (imp ? num(c.prev_euro) / imp * 100 : 0) : num(c.perc);
  var prev = euro ? num(c.prev_euro) : imp * perc / 100, minimo = imp * min / 100;
  var netti = (c.netti || []).reduce(function (t, x) { return t + num(x.imp); }, 0), ggAut = c.aut_netto ? totCat(c).aut : 0, mat = Math.max(0, gg - ggAut) * cg + netti;
  return { netti: netti, ggAut: ggAut, imp: imp, perc: perc, min: min, cg: cg, gg: gg, prev: prev, minimo: minimo, mat: mat, raggiunta: imp ? mat / imp * 100 : 0, cat: totCat(c), mTot: (c.mesi || []).length, mOk: (c.mesi || []).filter(function (m) { return m.ctrl; }).length, manca: Math.max(0, prev - mat), ggManca: cg ? Math.max(0, prev - mat) / cg : null, oltre: Math.max(0, mat - prev), ggOltre: cg ? Math.max(0, mat - prev) / cg : null };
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
  var h = '<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:12px"><button class="btn sec2 sm" data-act="lista">&larr; Elenco</button><b id="tit" style="flex:1;font-size:18px;min-width:120px">' + esc(c.nome || 'Senza nome') + '</b><button class="btn dng sm" data-act="elimina">Elimina</button></div>';
  h += '<div class="box"><h3 style="margin:0 0 8px">Dati del cantiere</h3>' +
    '<label>Nome<input data-k="nome" value="' + esc(c.nome || '') + '" autocomplete="off"></label>' +
    fi('importo', 'Importo lavori edili (€)', 'es. 100000') +
    '<div style="margin:2px 0 10px"><div class="small muted" style="margin-bottom:4px">Manodopera prevista: come la indichi?</div><div style="display:flex;gap:8px;flex-wrap:wrap"><button type="button" class="btn sm ' + (c.modo === 'euro' ? 'sec2' : '') + '" data-act="modo" data-v="perc">Scrivo io la percentuale</button><button type="button" class="btn sm ' + (c.modo === 'euro' ? '' : 'sec2') + '" data-act="modo" data-v="euro">Scrivo l\'importo, calcola lui la %</button></div></div>' +
    (c.modo === 'euro' ? fi('prev_euro', 'Importo della manodopera prevista (€)', 'es. 12000') + '<p style="margin:-4px 0 10px">Percentuale calcolata: <b id="pcalc" style="font-size:18px;color:#c9a8ff">' + dec(k.perc, 4) + '%</b></p>' : fi('perc', 'Manodopera prevista (% sull\'importo)', 'es. 10')) +
    '' + fi('costo_gg', 'Costo di una giornata (€) – formula provvisoria', 'es. 180') + '</div>';
  h += '<div class="box" id="ris">' + risultati(k) + '</div>';
  h += '<div class="box"><div style="display:flex;align-items:center;gap:8px;margin-bottom:8px"><h3 style="margin:0;flex:1">Giornate lavorate</h3><button class="btn sm" data-act="mese">+ Mese</button></div>' +
    elencoMesi(c) +
    '<p style="margin:12px 0 0;display:flex;gap:8px;flex-wrap:wrap"><button class="btn sec2" data-act="pdf">Leggi giornate dai PDF</button>' + ((c.mesi || []).length ? '<button class="btn" data-act="xls" style="background:#1f8f4e;border-color:#1f8f4e;color:#fff">Esporta in Excel</button>' : '') + '</p></div>';
  h += '<div class="box" id="netti">' + nettiBox(c) + '</div>';
  $('#main').innerHTML = h;
}
var TIPI_NT = ['Ditta esterna', 'Lavoratore autonomo'];
function nettiBox(c) {
  var L = c.netti || [], tot = L.reduce(function (t, x) { return t + num(x.imp); }, 0), g = totCat(c).aut;
  return '<div style="display:flex;align-items:center;gap:8px;margin-bottom:4px"><h3 style="margin:0;flex:1">Autonomi e ditte esterne (EdilConnect)</h3><button class="btn sm" data-act="nt-add">+ Importo</button></div>' +
    '<p class="muted small" style="margin:0 0 8px">Scrivi l\'importo denunciato su EdilConnect per ogni lavoratore autonomo o ditta esterna. Si somma alla manodopera maturata.</p>' +
    (L.length ? L.map(function (x, i) {
      return '<div style="border:1px solid var(--line);border-radius:10px;padding:8px;margin-bottom:8px"><div style="display:flex;gap:6px"><input data-nt="nome" data-i="' + i + '" value="' + esc(x.nome || '') + '" placeholder="Nome ditta o autonomo" autocomplete="off" style="flex:1;min-width:0;margin:0"><button class="btn sec2 sm" data-act="nt-del" data-v="' + i + '">✕</button></div>' +
        '<div style="display:flex;gap:6px;margin-top:6px"><select data-nt="tipo" data-i="' + i + '" style="margin:0;flex:1">' + TIPI_NT.map(function (t) { return '<option' + (x.tipo === t ? ' selected' : '') + '>' + t + '</option>'; }).join('') + '</select><input data-nt="mese" data-i="' + i + '" type="month" value="' + esc(x.mese || '') + '" style="margin:0;flex:1"></div>' +
        '<input data-nt="imp" data-i="' + i + '" value="' + esc(x.imp || '') + '" inputmode="decimal" placeholder="Importo denunciato su EdilConnect in € (es. 3500)" autocomplete="off" style="margin:6px 0 0"></div>';
    }).join('') + '<p style="margin:4px 0 8px">Totale autonomi e ditte esterne: <b id="nt-tot">' + eur(tot) + '</b></p>' : '<p class="muted small">Nessun importo inserito.</p>') +
    (g ? '<label style="display:flex;gap:8px;align-items:center;margin:6px 0 0"><input type="checkbox" data-nt-flag="1" style="width:auto;margin:0"' + (c.aut_netto ? ' checked' : '') + '><span>Per i lavoratori autonomi uso solo gli importi netti: non contare le loro ' + dec(g) + ' giornate × costo</span></label>' : '');
}
function nSel() { return Object.keys(ui.sel || {}).filter(function (k) { return ui.sel[k]; }).length; }
function barraSel(y, l) {
  if (ui.selY !== y) return '<div style="padding:6px 6px 0"><button type="button" class="btn sm sec2" data-act="sel-on" data-v="' + y + '">Scegli i mesi da cancellare</button></div>';
  var n = nSel();
  return '<div style="padding:8px 6px 0;display:flex;gap:6px;flex-wrap:wrap;align-items:center"><button type="button" class="btn sm sec2" data-act="sel-tutti" data-v="' + y + '">Tutti i mesi del ' + y + '</button><button type="button" class="btn sm sec2" data-act="sel-nessuno">Nessuno</button><button type="button" class="btn sm dng" data-act="sel-del"' + (n ? '' : ' disabled') + '>Cancella ' + n + (n === 1 ? ' mese' : ' mesi') + '</button><button type="button" class="btn sm sec2" data-act="sel-off">Annulla</button></div><p class="muted small" style="margin:6px 8px 0">Tocca i mesi da cancellare.</p>';
}
var CATS = [['dip', 'Dipendenti', '#4d8dff'], ['tit', 'Soci', '#f5c518'], ['aut', 'Lavoratori autonomi', '#2ecc8f']];
function nomiDi(det, cat) { if (!det) return []; if (det.nomi && det.nomi[cat]) return det.nomi[cat]; return cat === 'aut' && det.nomiAut ? det.nomiAut : []; }
function nomeBello(n) { return String(n || '').replace(/\s+/g, ' ').trim().toLowerCase().replace(/(^|\s)\S/g, function (x) { return x.toUpperCase(); }); }
function giorniLista(t) { var o = {}; String(t || '').split(/[^0-9]+/).forEach(function (x) { var n = parseInt(x, 10); if (n >= 1 && n <= 31) o[n] = 1; }); return Object.keys(o).map(Number).sort(function (a, b) { return a - b; }); }
function calGriglia(cat, i, d) {
  var ms = ($('#fm-mese') && $('#fm-mese').value) || oggiMese(), a = +ms.slice(0, 4), m = +ms.slice(5, 7), n = new Date(a, m, 0).getDate(), sel = giorniLista(d), NG = ['D', 'L', 'M', 'M', 'G', 'V', 'S'], h = '<div style="display:grid;grid-template-columns:repeat(7,1fr);gap:3px;margin-top:6px">';
  for (var k = 1; k <= 7; k++) h += '<div class="small muted" style="text-align:center;font-size:10px">' + ['L', 'M', 'M', 'G', 'V', 'S', 'D'][k - 1] + '</div>';
  var off = (new Date(a, m - 1, 1).getDay() + 6) % 7; for (k = 0; k < off; k++) h += '<div></div>';
  for (var g = 1; g <= n; g++) { var w = new Date(a, m - 1, g).getDay(), fest = w === 0 || w === 6, on = sel.indexOf(g) >= 0;
    h += '<button type="button" data-act="fa-day" data-cat="' + cat + '" data-i="' + i + '" data-day="' + g + '" style="padding:7px 0;border-radius:6px;font-size:13px;border:1px solid ' + (on ? '#2ecc8f' : fest ? '#7a3040' : '#2b3a66') + ';background:' + (on ? '#2ecc8f' : fest ? '#4a1d2a' : 'transparent') + ';color:' + (on ? '#06281b' : fest ? '#ff9aa8' : 'inherit') + ';font-weight:' + (on ? 800 : 400) + '">' + g + '</button>'; }
  return h + '</div>';
}
function numMese(m) { return num(m.giorn); }
function elencoMesi(c) {
  var ms = (c.mesi || []); if (!ms.length) return '<p class="muted small">Nessun mese inserito.</p>';
  var anni = {}; ms.forEach(function (m) { var y = String(m.mese).slice(0, 4); (anni[y] = anni[y] || []).push(m); });
  return Object.keys(anni).sort().reverse().map(function (y) {
    var l = anni[y].sort(function (a, b) { return a.mese < b.mese ? 1 : -1; }), tot = l.reduce(function (t, m) { return t + numMese(m); }, 0), ap = ui.anni && ui.anni[y];
    return '<div style="border:1px solid var(--line);border-radius:10px;margin-bottom:8px;overflow:hidden"><div data-act="anno" data-v="' + y + '" style="cursor:pointer;display:flex;align-items:center;gap:8px;padding:11px 12px;background:rgba(176,124,255,.12)"><b style="flex:1;font-size:17px">' + y + '</b><span class="muted small">' + l.length + (l.length === 1 ? ' mese' : ' mesi') + ' · ' + dec(tot) + ' giornate · ' + l.filter(function (m) { return m.ctrl; }).length + '/' + l.length + ' controllati</span><span style="color:#c9a8ff">' + (ap ? '▲' : '▼') + '</span></div>' +
      (ap ? boxCatAnno(l) + barraSel(y, l) + '<div class="list" style="padding:6px">' + l.map(function (m) { var z = numMese(m) === 0; var sm = ui.selY === y; return '<div class="row" style="cursor:pointer" data-act="' + (sm ? 'sel-mese' : 'det-mese') + '" data-v="' + m.id + '"><span class="bar" style="background:' + (z ? '#6b7699' : '#b07cff') + '"></span>' + (sm ? '<input type="checkbox" tabindex="-1" style="width:22px;height:22px;margin:0 6px 0 0;pointer-events:none"' + (ui.sel && ui.sel[m.id] ? ' checked' : '') + '>' : '') + '<div style="flex:1;min-width:0"><b>' + esc(mesiTxt(m.mese)) + '</b>' + (sm ? '' : '<div style="margin:3px 0 1px"><span data-act="ctrl" data-v="' + m.id + '" style="display:inline-block;padding:3px 9px;border-radius:12px;font-size:12px;font-weight:700;border:1px solid ' + (m.ctrl ? '#2ecc8f' : '#ffb86b') + ';color:' + (m.ctrl ? '#2ecc8f' : '#ffb86b') + ';background:' + (m.ctrl ? 'rgba(46,204,143,.12)' : 'rgba(255,184,107,.1)') + '">' + (m.ctrl ? '☑ Controllato da me' : '☐ ' + (m.fonte && m.fonte.indexOf('letto') === 0 ? 'Calcolato dal programma · da controllare' : 'Da controllare')) + '</span></div>') + (z ? '<div class="small" style="color:#ffb86b">Manodopera non presente</div>' : (m.det ? '<div class="small"><span style="color:#7fb0ff">Dip ' + dec(num(m.det.dip)) + '</span> · <span style="color:#f5c518">Soci ' + dec(num(m.det.tit)) + '</span> · <span style="color:#2ecc8f">Aut ' + dec(num(m.det.aut)) + '</span></div>' : '')) + '</div>' + (z ? '' : '<b style="font-size:18px">' + dec(numMese(m)) + '</b>') + (sm ? '' : '<span style="color:#93a3cc">›</span>') + '</div>'; }).join('') + '</div>' : '') + '</div>';
  }).join('');
}
function dettaglioMese(id) {
  var c = cur(), m = c.mesi.filter(function (x) { return x.id === id; })[0]; if (!m) return; var d = m.det;
  modal('<h2>' + esc(mesiTxt(m.mese)) + '</h2>' + (numMese(m) === 0 ? '<p style="color:#ffb86b;font-weight:700">Manodopera non presente</p>' : '<p style="font-size:22px;margin:0 0 8px"><b>' + dec(numMese(m)) + '</b> <span class="muted small">giornate contate</span></p>') +
    (d ? '<div class="list">' + CATS.map(function (ct) { var nm = nomiDi(d, ct[0]); return '<div class="row"><span class="bar" style="background:' + ct[2] + '"></span><div style="flex:1"><b>' + ct[1] + '</b>' + (nm.length ? '<div class="small muted">' + nm.slice().sort(function (a, b) { return num(b.g) - num(a.g); }).map(function (q) { return esc(nomeBello(q.n)) + ' <b>' + dec(num(q.g)) + '</b>' + (q.d ? ' <span style="color:#9fb0e0">(giorni ' + esc(q.d) + ')</span>' : ''); }).join('<br>') + '</div>' : (num(d[ct[0]]) > 0 ? '<div class="small" style="color:#ffb86b">nomi non salvati: aggiungili con Modifica</div>' : '')) + '</div><b>' + dec(d[ct[0]] || 0) + '</b></div>'; }).join('') + '</div>' + (m.sel ? '<p class="muted small">Contati nel totale: ' + esc(m.sel) + '</p>' : '') : '<p class="muted small">Giornate inserite a mano: nessun dettaglio per categoria.</p>') +
    '<label class="ck" style="display:flex;gap:10px;align-items:center;margin:10px 0;padding:10px;border:1px solid ' + (m.ctrl ? '#2ecc8f' : '#ffb86b') + ';border-radius:10px;color:var(--tx)"><input type="checkbox" id="dt-ctrl" data-act="ctrl-box" data-v="' + m.id + '" style="width:24px;height:24px;margin:0"' + (m.ctrl ? ' checked' : '') + '> <span><b>Ho controllato io queste giornate</b><br><span class="muted small">' + (m.ctrl ? 'Controllato da te' : 'Per ora sono ' + (m.fonte && m.fonte.indexOf('letto') === 0 ? 'calcolate dal programma' : 'da controllare')) + '</span></span></label>' + '<p class="muted small">' + esc(m.fonte || 'inserite a mano') + (m.note ? ' · ' + esc(m.note) : '') + '</p><div class="foot"><button type="button" class="btn sec2" data-act="chiudi">Chiudi</button><button type="button" class="btn" data-act="mod-mese" data-v="' + m.id + '">Modifica</button></div>');
}
function totCat(c) { var t = { dip: 0, tit: 0, aut: 0, n: 0, senza: 0 }; (c.mesi || []).forEach(function (m) { if (m.det) { t.dip += num(m.det.dip); t.tit += num(m.det.tit); t.aut += num(m.det.aut); t.n++; } else if (numMese(m)) t.senza++; }); return t; }
function boxCat(t, mt) {
  var T = function (col, lab, v) { return '<div style="flex:1;min-width:92px;border:1px solid var(--line);border-left:4px solid ' + col + ';border-radius:10px;padding:8px 10px"><div class="muted small">' + lab + '</div><b style="font-size:19px">' + dec(v) + '</b></div>'; };
  return '<div style="display:flex;gap:8px;flex-wrap:wrap;margin:' + (mt == null ? 12 : mt) + 'px 0 4px">' + T('#4d8dff', 'Dipendenti', t.dip) + T('#f5c518', 'Soci', t.tit) + T('#2ecc8f', 'Autonomi', t.aut) + '</div>' + (t.senza ? '<p class="muted small" style="margin:4px 0 0">' + t.senza + (t.senza === 1 ? ' mese inserito a mano non è' : ' mesi inseriti a mano non sono') + ' divisi per categoria.</p>' : '');
}
function boxCatAnno(l) { var t = totCat({ mesi: l }); return t.n ? '<div style="padding:6px 6px 0">' + boxCat(t, 4) + '</div>' : ''; }
function dettCalc(c) {
  var cg = num(c.costo_gg), mesi = [], sM = 0, nett = (c.netti || []).filter(function (x) { return num(x.imp) || x.nome; }), sN = nett.reduce(function (t, x) { return t + num(x.imp); }, 0);
  (c.mesi || []).slice().sort(function (a, b) { return a.mese < b.mese ? -1 : 1; }).forEach(function (m) {
    var gc = Math.max(0, numMese(m) - (c.aut_netto && m.det ? num(m.det.aut) : 0)); if (!gc) return;
    var e = gc * cg; sM += e; mesi.push({ mese: m.mese, gc: gc, e: e, det: m.det });
  });
  return { cg: cg, mesi: mesi, sM: sM, nett: nett, sN: sN, tot: sM + sN };
}
function dettaglioHtml(c, k) {
  var d = dettCalc(c), R = function (a, b, cl) { return '<div style="display:flex;gap:8px;justify-content:space-between;padding:5px 0;border-bottom:1px solid var(--line);' + (cl || '') + '"><span style="flex:1;min-width:0">' + a + '</span><b style="white-space:nowrap">' + b + '</b></div>'; };
  var h = '<h3 style="margin:16px 0 4px">Come si calcola</h3><div class="muted small" style="margin-bottom:4px">Giornate di dipendenti e soci × costo giornata (' + (d.cg ? eur(d.cg) + ' al giorno' : 'costo giornata non scritto') + ')</div>';
  h += d.mesi.length ? d.mesi.map(function (m) { return R(esc(mesiTxt(m.mese)) + '<div class="muted small">' + dec(m.gc) + ' gg × ' + eur(d.cg) + '</div>', eur(m.e)); }).join('') : '<p class="muted small">Nessuna giornata inserita.</p>';
  h += R('<b>Totale giornate</b>', eur(d.sM), 'border-bottom:2px solid var(--line)');
  h += '<div class="muted small" style="margin:10px 0 4px">Lavoratori autonomi e ditte esterne: importo denunciato su EdilConnect</div>';
  h += d.nett.length ? d.nett.map(function (x) { return R(esc(x.nome || 'senza nome') + '<div class="muted small">' + esc(x.tipo || '') + (x.mese ? ' · ' + esc(mesiTxt(x.mese)) : '') + '</div>', eur(num(x.imp))); }).join('') : '<p class="muted small">Nessun importo inserito.</p>';
  h += R('<b>Totale autonomi e ditte esterne</b>', eur(d.sN), 'border-bottom:2px solid var(--line)');
  h += R('<b style="font-size:16px">MANODOPERA MATURATA</b><div class="muted small">' + eur(d.sM) + ' + ' + eur(d.sN) + '</div>', '<span style="font-size:18px">' + eur(d.tot) + '</span>', 'border-bottom:0');
  h += '<div class="muted small" style="margin-top:6px">' + eur(d.tot) + ' ÷ ' + eur(k.imp) + ' = <b>' + dec(k.raggiunta) + '%</b> dell\'importo lavori · prevista ' + eur(k.prev) + ' (' + dec(k.perc) + '%) · ' + (k.prev > 0 && k.mat > k.prev ? 'superata di ' + eur(k.oltre) : 'ancora da maturare ' + eur(k.manca)) + '</div>';
  return h;
}
function risultati(k) {
  var s = '<h3 style="margin:0 0 8px">Risultato</h3>' +
    '<div class="fgrid"><div><div class="muted small">Manodopera prevista</div><b style="font-size:20px">' + eur(k.prev) + '</b><div class="muted small">' + dec(k.perc) + '% di ' + eur(k.imp) + '</div></div>' +
    '<div><div class="muted small">Giornate totali</div><b style="font-size:20px">' + dec(k.gg) + '</b></div></div>' +
    barra(k.mat, k.prev) +
    '<div class="fgrid"><div><div class="muted small">Manodopera maturata</div><b style="font-size:20px">' + eur(k.mat) + '</b><div class="muted small">giornate × costo giornata</div></div>' +
    (k.prev > 0 && k.mat > k.prev ? '<div><div class="muted small">Superata di</div><b style="font-size:20px;color:#2ecc8f">' + eur(k.oltre) + '</b>' + (k.ggOltre != null ? '<div class="muted small" style="color:#2ecc8f">circa ' + dec(k.ggOltre, 1) + ' giornate in più</div>' : '') + '</div></div>' : '<div><div class="muted small">Ancora da maturare</div><b style="font-size:20px">' + eur(k.manca) + '</b>' + (k.ggManca != null ? '<div class="muted small">circa ' + dec(k.ggManca, 1) + ' giornate</div>' : '') + '</div></div>') +
    '<p style="margin:10px 0 0">Incidenza raggiunta: <b>' + dec(k.raggiunta) + '%</b> dell\'importo lavori</p>' + (k.cat && k.cat.n ? '<div class="muted small" style="margin-top:12px">Giornate divise per categoria (tutti i mesi)</div>' + boxCat(k.cat, 4) : '') + (k.mTot ? '<p class="small" style="margin:10px 0 0;color:' + (k.mOk === k.mTot ? '#2ecc8f' : '#ffb86b') + '"><b>Mesi controllati da te: ' + k.mOk + ' su ' + k.mTot + '</b>' + (k.mOk === k.mTot ? ' ✓' : ' — gli altri sono ancora da controllare') + '</p>' : '');
  s += dettaglioHtml(cur(), k);
  return s + '<p style="margin:14px 0 0"><button type="button" class="btn sm sec2" data-act="ris-pdf">Scarica il risultato in PDF</button></p>';
}
function pdfLib() {
  if (window.jspdf) return Promise.resolve();
  return new Promise(function (ok, ko) { var t = document.createElement('script'); t.src = 'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js'; t.onload = ok; t.onerror = function () { ko(new Error('rete')); }; document.head.appendChild(t); });
}
function creaPdfRis() {
  var c = cur(), k = calc(c);
  toast('Preparo il PDF…');
  pdfLib().then(function () {
    var pdf = new window.jspdf.jsPDF({ unit: 'mm', format: 'a4', compress: true }), L = 15, R = 195, y = 16, NAVY = [18, 38, 76], GR = [90, 100, 125];
    var t = function (x, s) { return String(s == null ? '' : s).replace(/[^\x20-\x7e\xa0-\xff€]/g, function (ch) { return ({ '–': '-', '—': '-', '’': "'", '‘': "'", '“': '"', '”': '"', '✓': 'OK' })[ch] || ''; }); };
    var nuova = function (h) { if (y + h > 280) { pdf.addPage(); y = 16; } };
    pdf.setFillColor(NAVY[0], NAVY[1], NAVY[2]); pdf.rect(0, 0, 210, 26, 'F');
    pdf.setTextColor(255, 255, 255); pdf.setFont('helvetica', 'bold'); pdf.setFontSize(16); pdf.text('INCIDENZA MANODOPERA RAGGIUNTA', L, 12);
    pdf.setFont('helvetica', 'normal'); pdf.setFontSize(10); pdf.text('Edilizia Crocioni S.N.C. - risultato del cantiere', L, 19);
    pdf.text(new Date().toLocaleDateString('it-IT'), R, 19, { align: 'right' }); y = 38;
    pdf.setTextColor(20, 25, 45); pdf.setFont('helvetica', 'bold'); pdf.setFontSize(18); pdf.text(t(0, c.nome || 'Cantiere'), L, y); y += 10;
    var voce = function (lab, val, sub, x, yy) { pdf.setFont('helvetica', 'normal'); pdf.setFontSize(9); pdf.setTextColor(GR[0], GR[1], GR[2]); pdf.text(lab, x, yy); pdf.setFont('helvetica', 'bold'); pdf.setFontSize(15); pdf.setTextColor(20, 25, 45); pdf.text(t(0, val), x, yy + 7); if (sub) { pdf.setFont('helvetica', 'normal'); pdf.setFontSize(9); pdf.setTextColor(GR[0], GR[1], GR[2]); pdf.text(t(0, sub), x, yy + 12); } };
    voce('Importo lavori edili', eur(k.imp), '', L, y); voce('Manodopera prevista', eur(k.prev), dec(k.perc) + '% dell\'importo lavori', 75, y); voce('Giornate totali', dec(k.gg), '', 145, y); y += 22;
    var ratio = k.prev > 0 ? k.mat / k.prev : 0, p = Math.min(1, ratio), W = R - L, cols = [[255, 90, 95], [255, 138, 26], [245, 197, 24], [46, 204, 143]], stops = [0, .35, .65, 1];
    pdf.setFillColor(225, 229, 240); pdf.roundedRect(L, y, W, 6, 3, 3, 'F');
    var n = Math.max(1, Math.round(p * 120)); for (var i = 0; i < n; i++) { var f = (i + .5) / 120, j = 0; while (j < 2 && f > stops[j + 1]) j++; var u = (f - stops[j]) / (stops[j + 1] - stops[j]); pdf.setFillColor(Math.round(cols[j][0] + (cols[j + 1][0] - cols[j][0]) * u), Math.round(cols[j][1] + (cols[j + 1][1] - cols[j][1]) * u), Math.round(cols[j][2] + (cols[j + 1][2] - cols[j][2]) * u)); if (p > 0) pdf.rect(L + i * (W * p / n), y, W * p / n + .2, 6, 'F'); }
    pdf.setFont('helvetica', 'normal'); pdf.setFontSize(9); pdf.setTextColor(GR[0], GR[1], GR[2]); pdf.text(dec(ratio * 100, 1) + '% della manodopera prevista', L, y + 11); y += 19;
    voce('Manodopera maturata', eur(k.mat), k.netti ? 'giornate x costo + EdilConnect ' + eur(k.netti) : 'giornate x costo giornata', L, y);
    if (k.prev > 0 && k.mat > k.prev) voce('Superata di', eur(k.oltre), k.ggOltre != null ? 'circa ' + dec(k.ggOltre, 1) + ' giornate in piu' : '', 75, y); else voce('Ancora da maturare', eur(k.manca), k.ggManca != null ? 'circa ' + dec(k.ggManca, 1) + ' giornate' : '', 75, y);
    voce('Incidenza raggiunta', dec(k.raggiunta) + '%', 'dell\'importo lavori', 145, y); y += 22;
    var cat = [['Dipendenti', 'dip', [47, 95, 208]], ['Soci', 'tit', [183, 149, 11]], ['Lavoratori autonomi', 'aut', [30, 132, 73]]];
    if (k.cat && k.cat.n) { pdf.setFont('helvetica', 'bold'); pdf.setFontSize(11); pdf.setTextColor(NAVY[0], NAVY[1], NAVY[2]); pdf.text('Giornate divise per categoria (tutti i mesi)', L, y); y += 4; cat.forEach(function (ct, q) { var x = L + q * 61; pdf.setDrawColor(ct[2][0], ct[2][1], ct[2][2]); pdf.setFillColor(ct[2][0], ct[2][1], ct[2][2]); pdf.rect(x, y, 1.6, 15, 'F'); pdf.setFont('helvetica', 'normal'); pdf.setFontSize(9); pdf.setTextColor(GR[0], GR[1], GR[2]); pdf.text(ct[0], x + 4, y + 5); pdf.setFont('helvetica', 'bold'); pdf.setFontSize(14); pdf.setTextColor(20, 25, 45); pdf.text(dec(k.cat[ct[1]]), x + 4, y + 12); }); y += 22; }
    if (k.mTot) { pdf.setFont('helvetica', 'normal'); pdf.setFontSize(10); pdf.setTextColor(k.mOk === k.mTot ? 30 : 160, k.mOk === k.mTot ? 132 : 100, k.mOk === k.mTot ? 73 : 10); pdf.text('Mesi controllati da te: ' + k.mOk + ' su ' + k.mTot, L, y); y += 9; }
    var DT = dettCalc(c); nuova(24 + DT.mesi.length * 7 + DT.nett.length * 7);
    var rigaP = function (a, sub, b, bold, fillc) { nuova(sub ? 11 : 8); if (fillc) { pdf.setFillColor(fillc[0], fillc[1], fillc[2]); pdf.rect(L, y - 1, R - L, sub ? 10 : 7, 'F'); } pdf.setFont('helvetica', bold ? 'bold' : 'normal'); pdf.setFontSize(10); pdf.setTextColor(20, 25, 45); pdf.text(t(0, a), L + 2, y + 4); if (sub) { pdf.setFont('helvetica', 'normal'); pdf.setFontSize(8); pdf.setTextColor(GR[0], GR[1], GR[2]); pdf.text(t(0, sub), L + 2, y + 8); } pdf.setFont('helvetica', 'bold'); pdf.setFontSize(10); pdf.setTextColor(20, 25, 45); pdf.text(t(0, b), R - 1, y + 4, { align: 'right' }); y += sub ? 10 : 7; };
    pdf.setFillColor(NAVY[0], NAVY[1], NAVY[2]); pdf.rect(L, y, R - L, 7, 'F'); pdf.setTextColor(255, 255, 255); pdf.setFont('helvetica', 'bold'); pdf.setFontSize(10); pdf.text('COME SI CALCOLA LA MANODOPERA MATURATA', L + 2, y + 5); y += 9;
    pdf.setFont('helvetica', 'bold'); pdf.setFontSize(9); pdf.setTextColor(NAVY[0], NAVY[1], NAVY[2]); pdf.text('Giornate di dipendenti e soci x costo giornata (' + (DT.cg ? eur(DT.cg) + ' al giorno' : 'costo non scritto') + ')', L, y + 3); y += 6;
    DT.mesi.forEach(function (m) { var nm = mesiTxt(m.mese).replace(/^./, function (x) { return x.toUpperCase(); }); rigaP(nm, dec(m.gc) + ' gg x ' + eur(DT.cg), eur(m.e)); });
    rigaP('Totale giornate', '', eur(DT.sM), true, [255, 241, 207]); y += 3;
    pdf.setFont('helvetica', 'bold'); pdf.setFontSize(9); pdf.setTextColor(NAVY[0], NAVY[1], NAVY[2]); nuova(8); pdf.text('Lavoratori autonomi e ditte esterne: importo denunciato su EdilConnect', L, y + 3); y += 6;
    if (DT.nett.length) DT.nett.forEach(function (x) { rigaP(x.nome || 'senza nome', (x.tipo || '') + (x.mese ? ' - ' + mesiTxt(x.mese) : ''), eur(num(x.imp))); }); else { pdf.setFont('helvetica', 'normal'); pdf.setFontSize(9); pdf.setTextColor(GR[0], GR[1], GR[2]); pdf.text('Nessun importo inserito', L + 2, y + 3); y += 7; }
    rigaP('Totale autonomi e ditte esterne', '', eur(DT.sN), true, [255, 241, 207]); y += 3;
    rigaP('MANODOPERA MATURATA', eur(DT.sM) + ' + ' + eur(DT.sN), eur(DT.tot), true, [222, 232, 250]);
    pdf.setFont('helvetica', 'normal'); pdf.setFontSize(9); pdf.setTextColor(GR[0], GR[1], GR[2]); nuova(8); pdf.text(t(0, eur(DT.tot) + ' / ' + eur(k.imp) + ' = ' + dec(k.raggiunta) + '% dell\'importo lavori'), L + 2, y + 3); y += 12;
    var anni = anniDi(c);
    anni.forEach(function (an) {
      var ms = (c.mesi || []).filter(function (m) { return String(m.mese).slice(0, 4) === an; }).sort(function (a, b) { return a.mese < b.mese ? -1 : 1; });
      nuova(20 + ms.length * 7); pdf.setFillColor(NAVY[0], NAVY[1], NAVY[2]); pdf.rect(L, y, R - L, 7, 'F'); pdf.setTextColor(255, 255, 255); pdf.setFont('helvetica', 'bold'); pdf.setFontSize(10);
      pdf.text('ANNO ' + an, L + 2, y + 5); ['Dipendenti', 'Soci', 'Autonomi', 'Controllo'].forEach(function (h, q) { pdf.text(h, [90, 118, 146, 194][q], y + 5, { align: q === 3 ? 'right' : 'right' }); }); y += 7;
      var T = { dip: 0, tit: 0, aut: 0 };
      ms.forEach(function (m, q) {
        nuova(8); if (q % 2) { pdf.setFillColor(243, 246, 252); pdf.rect(L, y, R - L, 7, 'F'); }
        var d = m.det, nm = mesiTxt(m.mese).replace(/ \d{4}$/, '').replace(/^./, function (x) { return x.toUpperCase(); });
        pdf.setFont('helvetica', 'normal'); pdf.setFontSize(10); pdf.setTextColor(20, 25, 45); pdf.text(nm, L + 2, y + 5);
        if (num(m.giorn) === 0) { pdf.setTextColor(160, 100, 10); pdf.text('manodopera non presente', 90, y + 5, { align: 'right' }); }
        else if (d) { T.dip += num(d.dip); T.tit += num(d.tit); T.aut += num(d.aut); [d.dip, d.tit, d.aut].forEach(function (v, z) { pdf.text(dec(num(v)), [90, 118, 146][z], y + 5, { align: 'right' }); }); }
        else { pdf.setTextColor(GR[0], GR[1], GR[2]); pdf.text(dec(num(m.giorn)) + ' giornate (senza divisione)', 146, y + 5, { align: 'right' }); }
        pdf.setTextColor(m.ctrl ? 30 : 160, m.ctrl ? 132 : 100, m.ctrl ? 73 : 10); pdf.text(m.ctrl ? 'Controllato' : 'Da controllare', R - 1, y + 5, { align: 'right' }); y += 7;
      });
      nuova(9); pdf.setFillColor(255, 241, 207); pdf.rect(L, y, R - L, 7, 'F'); pdf.setFont('helvetica', 'bold'); pdf.setTextColor(NAVY[0], NAVY[1], NAVY[2]); pdf.text('TOTALE ' + an, L + 2, y + 5);
      [T.dip, T.tit, T.aut].forEach(function (v, z) { pdf.text(dec(v), [90, 118, 146][z], y + 5, { align: 'right' }); }); y += 13;
    });
    pdf.setFont('helvetica', 'italic'); pdf.setFontSize(8); pdf.setTextColor(GR[0], GR[1], GR[2]); nuova(8); pdf.text('Dipendenti, soci e lavoratori autonomi sono tenuti distinti e non sommati.', L, y);
    var nome = 'Incidenza manodopera raggiunta - ' + String(c.nome || 'cantiere').replace(/[^A-Za-z0-9À-ÿ ]+/g, ' ').replace(/\s+/g, ' ').trim() + '.pdf';
    pdf.save(nome); toast('PDF scaricato');
  }).catch(function () { toast('Per creare il PDF serve la connessione internet'); });
}
function aggiornaRis() { var c = cur(); if (c && $('#ris')) { var k = calc(c); $('#ris').innerHTML = risultati(k); if ($('#pcalc')) $('#pcalc').textContent = dec(k.perc, 4) + '%'; } }

/* ---- finestre ---- */
function modal(html) { var m = $('#modal'); m.innerHTML = '<div class="sheet" role="dialog" aria-modal="true">' + html + '</div>'; m.hidden = false; }
function chiudi() { var m = $('#modal'); m.hidden = true; m.innerHTML = ''; }
function oggiMese() { var d = new Date(); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2); }
function formMese(m) {
  var d = (m && m.det) || {}, f = function (ct) { var v = m && m.det ? d[ct[0]] : ''; return '<div style="border-left:4px solid ' + ct[2] + ';padding-left:8px;margin-bottom:10px"><label>' + ct[1] + '<input id="fm-' + ct[0] + '" inputmode="decimal" value="' + esc(v == null || v === 0 ? (v === 0 ? '0' : '') : String(v).replace('.', ',')) + '" placeholder="0" autocomplete="off"></label><div id="fm-rows-' + ct[0] + '"></div><div style="display:flex;gap:8px;flex-wrap:wrap"><button type="button" class="btn sm sec2" data-act="fa-add" data-cat="' + ct[0] + '">+ Aggiungi persona</button><button type="button" class="btn sm sec2" data-act="fa-copia" data-cat="' + ct[0] + '">Copia i nomi dal mese precedente</button></div></div>'; };
  modal('<h2>' + (m ? 'Modifica mese' : 'Nuovo mese') + '</h2><label>Mese<input type="month" id="fm-mese" value="' + esc(m ? m.mese : oggiMese()) + '"></label>' +
    '<div class="small muted" style="margin:4px 0 8px">Per ogni categoria scrivi il numero di giornate, oppure aggiungi le persone con il loro nome e i loro giorni (il numero si calcola da solo).</div>' +
    CATS.map(f).join('') +
    '<label>Giornate totali del mese<input id="fm-g" inputmode="decimal" value="' + esc(m ? m.giorn : '') + '" placeholder="si calcolano da sole se scrivi le categorie" autocomplete="off"></label>' +
    '<p class="small" style="margin:-4px 0 10px;color:#c9a8ff">Somma delle tre categorie: <b id="fm-somma">0</b></p>' +
    '<label>Note<input id="fm-n" value="' + esc(m ? m.note || '' : '') + '" autocomplete="off"></label><div class="foot">' + (m ? '<button type="button" class="btn dng" data-act="del-mese" data-v="' + m.id + '" style="margin-right:auto">Elimina</button>' : '') + '<button type="button" class="btn sec2" data-act="chiudi">Annulla</button><button type="button" class="btn" data-act="salva-mese" data-v="' + (m ? m.id : '') + '">Salva</button></div>');
  ui.fa = {}; CATS.forEach(function (ct) { ui.fa[ct[0]] = nomiDi(m && m.det, ct[0]).map(function (x) { return { n: x.n, g: x.g, d: x.d || '' }; }); });
  var somma = function () { var t = CATS.reduce(function (t, ct) { return t + num($('#fm-' + ct[0]).value); }, 0); $('#fm-somma').textContent = dec(t); return t; };
  CATS.forEach(function (ct) { $('#fm-' + ct[0]).addEventListener('input', function () { var t = somma(); if (!$('#fm-g').dataset.mano) $('#fm-g').value = t ? String(t).replace('.', ',') : ''; }); });
  $('#fm-g').addEventListener('input', function () { this.dataset.mano = '1'; });
  somma(); $('#fm-mese').addEventListener('change', function () { CATS.forEach(function (ct) { disegnaFa(ct[0]); }); }); CATS.forEach(function (ct) { disegnaFa(ct[0]); }); $('#fm-dip').focus();
}
function disegnaFa(cat) {
  var box = $('#fm-rows-' + cat); if (!box) return; var fa = ui.fa[cat] || [];
  box.innerHTML = fa.map(function (r, i) { var hd = giorniLista(r.d).length > 0; return '<div style="margin:8px 0;padding:6px;border:1px solid #2b3a66;border-radius:8px"><div style="display:flex;gap:6px;align-items:center"><input data-fa="n" data-i="' + i + '" value="' + esc(r.n) + '" placeholder="Nome persona o ditta" autocomplete="off" style="flex:1;min-width:0"><input data-fa="g" data-i="' + i + '" value="' + esc(r.g === 0 || r.g ? String(r.g).replace('.', ',') : '') + '" placeholder="giorni" inputmode="decimal" autocomplete="off" style="width:74px;opacity:' + (hd ? '.7' : '1') + '"' + (hd ? ' readonly' : '') + '><button type="button" class="btn sm dng" data-act="fa-del" data-cat="' + cat + '" data-v="' + i + '" aria-label="Togli">✕</button></div>' + calGriglia(cat, i, r.d) + '</div>'; }).join('');
  Array.prototype.forEach.call(box.querySelectorAll('input'), function (inp) { inp.addEventListener('input', function () { var r = ui.fa[cat][+this.dataset.i]; r[this.dataset.fa] = this.value; if (this.dataset.fa === 'd') { var gl = giorniLista(this.value), gi = this.parentNode.parentNode.querySelector('[data-fa=g]'); if (gl.length) { r.g = String(gl.length); gi.value = r.g; gi.readOnly = true; gi.style.opacity = .7; } else { gi.readOnly = false; gi.style.opacity = 1; } } sommaFa(cat); }); });
  sommaFa(cat);
}
function sommaFa(cat) {
  var fa = ui.fa[cat] || [], a = $('#fm-' + cat); if (!a) return;
  if (fa.length) { var t = fa.reduce(function (t, r) { return t + num(r.g); }, 0); a.value = t ? String(Math.round(t * 100) / 100).replace('.', ',') : '0'; a.readOnly = true; a.style.opacity = .7; a.dispatchEvent(new Event('input')); }
  else { a.readOnly = false; a.style.opacity = 1; }
}
function salvaMese(id, mese, giorn, note, fonte, det, sel) {
  var c = cur(); c.mesi = c.mesi || []; var m = id ? c.mesi.filter(function (x) { return x.id === id; })[0] : null;
  if (!m) { m = c.mesi.filter(function (x) { return x.mese === mese; })[0]; if (!m) { m = { id: uid() }; c.mesi.push(m); } }
  m.mese = mese; m.giorn = String(giorn); m.note = note || ''; m.fonte = fonte || (m.fonte && id ? m.fonte : 'inserite a mano'); if (fonte && fonte.indexOf('letto dal PDF ') === 0) m.ctrl = false; if (det) { m.det = det; m.sel = sel || ''; } else if (!id) { delete m.det; delete m.sel; } save();
}

/* ---- lettura PDF «DURC CONGRUITA'»: persone × giorni, conta le giornate per sigla del cantiere ---- */
function sigleScelte(txt) { return String(txt || '').split(/[,;\n]+/).map(function (x) { return x.trim().toUpperCase(); }).filter(Boolean); }
function catScelte(c) { var k = c.cat || {}; return { dip: k.dip !== false, tit: k.tit !== false, aut: k.aut !== false }; }
function leggiPdf(file) {
  return file.arrayBuffer().then(function (ab) { return window.caricaPdfjs().then(function (lib) { return lib.getDocument({ data: new Uint8Array(ab) }).promise; }); }).then(function (doc) {
    return doc.getPage(1).then(function (pg) { return pg.getTextContent(); });
  }).then(function (tc) {
    var items = tc.items.map(function (i) { return { x: i.transform[4], y: i.transform[5], w: i.width, s: i.str }; });
    var a = window.DurcPdf.analizza(items); a.cont = window.DurcPdf.conta(a); return a;
  });
}
function detMese(r, c) {
  var d = { dip: 0, tit: 0, aut: 0 }; if (!r.a) return d; var sg = sigleScelte(c.sigla);
  var nn = { dip: {}, tit: {}, aut: {} };
  Object.keys(r.a.cont.sigle).forEach(function (k) { if (sg.indexOf(k.toUpperCase()) < 0) return; var v = r.a.cont.sigle[k]; d.dip += v.dip; d.tit += v.tit; d.aut += v.aut; CATS.forEach(function (ct) { var o = (v.nomi || {})[ct[0]] || {}; Object.keys(o).forEach(function (n) { nn[ct[0]][n] = (nn[ct[0]][n] || 0) + o[n]; }); }); });
  d.nomi = {}; CATS.forEach(function (ct) { var o = nn[ct[0]]; d.nomi[ct[0]] = Object.keys(o).map(function (n) { return { n: n, g: o[n] }; }); });
  return d;
}
function selTxt(c) { var k = catScelte(c); return [k.dip && 'dipendenti', k.tit && 'soci', k.aut && 'autonomi'].filter(Boolean).join(', '); }
function totaleMese(r, c) {
  if (!r.a) return 0; var sg = sigleScelte(c.sigla), cs = catScelte(c), t = 0;
  Object.keys(r.a.cont.sigle).forEach(function (k) { if (sg.indexOf(k.toUpperCase()) < 0) return; var v = r.a.cont.sigle[k]; t += (cs.dip ? v.dip : 0) + (cs.tit ? v.tit : 0) + (cs.aut ? v.aut : 0); });
  return t;
}
function nomeCantiere(r, k) { var m = (r.a.cantieri || []).filter(function (x) { return x.sigla.toUpperCase() === k.toUpperCase(); })[0]; return m ? m.nome : ''; }
function elencoPdf() {
  var c = cur(), p = ui.pdf || [], cs = catScelte(c);
  var box = $('#pd-res'); if (!box) return;
  box.innerHTML = p.map(function (r, i) {
    if (r.err || !r.a.mese) return '<div class="box" style="margin:8px 0"><b>' + esc(r.nome) + '</b><div style="color:#ff8f8f">' + esc(r.err || (r.a.errori[0] || 'Non riconosco questo foglio.')) + '</div></div>';
    var mese = r.a.anno + '-' + r.a.mese, ch = Object.keys(r.a.cont.sigle).map(function (k) { var v = r.a.cont.sigle[k], on = sigleScelte(c.sigla).indexOf(k.toUpperCase()) >= 0, nm = nomeCantiere(r, k); return '<button type="button" class="btn sm ' + (on ? '' : 'sec2') + '" data-act="pd-sig" data-v="' + esc(k) + '" title="' + esc(nm) + '" style="margin:2px">' + esc(k) + ' · ' + dec(v.dip + v.tit + v.aut) + '</button>'; }).join('');
    var t = totaleMese(r, c), sg = sigleScelte(c.sigla);
    return '<div class="box" style="margin:8px 0"><b>' + esc(mesiTxt(mese)) + '</b> <span class="muted small">' + esc(r.nome) + '</span><div class="small muted" style="margin:6px 0 2px">Tocca la sigla del tuo cantiere (accanto: giornate totali di tutti):</div><div>' + ch + '</div>' +
      (sg.length && t === 0 ? '<div style="margin-top:8px;color:#ffb86b"><b>' + esc(mesiTxt(mese)) + ': manodopera non presente</b></div>' : '<div style="margin-top:8px">Giornate del cantiere' + (sg.length ? ' «' + esc(sg.join(', ')) + '»' : '') + ': <b style="font-size:19px">' + dec(t) + '</b></div>' + (sg.length ? '<div class="small">Dipendenti <b>' + dec(detMese(r, c).dip) + '</b> · Soci <b>' + dec(detMese(r, c).tit) + '</b> · Autonomi <b>' + dec(detMese(r, c).aut) + '</b></div>' : '')) +
      '<div class="small muted">Ferie ' + dec(r.a.cont.assenze.ferie) + ' · malattia ' + dec(r.a.cont.assenze.malattia) + ' · cassa integrazione ' + dec(r.a.cont.assenze.cig) + ' (non contate)</div>' +
      '<div style="margin-top:8px"><button type="button" class="btn sm" data-act="pdf-usa" data-v="' + i + '"' + (sg.length ? '' : ' disabled') + '>Salva questo mese</button></div></div>';
  }).join('') + (p.filter(function (r) { return r.a && r.a.mese; }).length > 1 ? '<p><button type="button" class="btn" data-act="pdf-tutti"' + (sigleScelte(c.sigla).length ? '' : ' disabled') + '>Salva tutti i mesi</button></p>' : '');
}
function vistaPdf() {
  var c = cur(), cs = catScelte(c);
  modal('<h2>Leggi giornate dai PDF</h2><p class="muted small" style="margin-top:-6px">Scegli i PDF «DURC CONGRUITA\'» dei mesi (anche tutti insieme). Il programma li legge e conta i giorni di ogni sigla.</p>' +
    '<label>PDF<input type="file" id="pd-file" accept="application/pdf" multiple></label>' +
    '<label>Sigla del tuo cantiere (anche più sigle, separate da virgola)<input id="pd-sigla" value="' + esc(c.sigla || '') + '" placeholder="es. CIP" autocomplete="off" autocapitalize="characters"></label>' +
    '<div style="margin-bottom:10px"><div class="small muted" style="margin-bottom:4px">Chi contare</div><div style="display:flex;gap:14px;flex-wrap:wrap">' + [['dip', 'Dipendenti'], ['tit', 'Titolari'], ['aut', 'Autonomi']].map(function (k) { return '<label class="ck" style="display:flex;gap:6px;align-items:center;margin:0;width:auto;color:var(--tx)"><input type="checkbox" data-cat="' + k[0] + '" style="width:20px;height:20px;margin:0"' + (cs[k[0]] ? ' checked' : '') + '> ' + k[1] + '</label>'; }).join('') + '</div></div>' +
    '<div id="pd-res"></div><div class="foot"><button type="button" class="btn sec2" data-act="chiudi">Chiudi</button></div>');
  $('#pd-sigla').addEventListener('input', function () { c.sigla = this.value; save(); elencoPdf(); });
  Array.prototype.forEach.call(document.querySelectorAll('[data-cat]'), function (x) { x.addEventListener('change', function () { c.cat = c.cat || {}; c.cat[this.dataset.cat] = this.checked; save(); elencoPdf(); }); });
  $('#pd-file').addEventListener('change', function () {
    var fl = Array.prototype.slice.call(this.files); if (!fl.length) return; $('#pd-res').innerHTML = '<p class="muted">Leggo i PDF…</p>';
    var res = []; fl.reduce(function (pr, f) { return pr.then(function () { return leggiPdf(f).then(function (a) { res.push({ nome: f.name, a: a }); }, function (e) { res.push({ nome: f.name, err: 'Non riesco a leggerlo (' + (e && e.message || 'errore') + ')' }); }); }); }, Promise.resolve()).then(function () {
      res.sort(function (x, y) { return ((x.a && x.a.anno + x.a.mese) || '') < ((y.a && y.a.anno + y.a.mese) || '') ? -1 : 1; }); ui.pdf = res; elencoPdf();
    });
  });
}
function copia(t) { if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(function () { toast('Copiato'); }, function () { toast('Copia non riuscita'); }); else toast('Copia non disponibile'); }

/* ---- Excel: una sola pagina, per anno e per mese, con nomi degli autonomi ---- */
function caricaExcelJs() {
  if (window.ExcelJS) return Promise.resolve(window.ExcelJS);
  return new Promise(function (ok, ko) { var sc = document.createElement('script'); sc.src = 'https://cdnjs.cloudflare.com/ajax/libs/exceljs/4.4.0/exceljs.min.js'; sc.onload = function () { ok(window.ExcelJS); }; sc.onerror = function () { ko(new Error('Rete non disponibile')); }; document.head.appendChild(sc); });
}
function anniDi(c) { var a = {}; (c.mesi || []).forEach(function (m) { a[String(m.mese).slice(0, 4)] = 1; }); return Object.keys(a).sort(); }
function formXls() {
  var c = cur(), an = anniDi(c);
  modal('<h2>Esporta in Excel</h2><p class="muted small" style="margin-top:-6px">Una sola pagina: per ogni anno e mese i giorni di dipendenti, soci e autonomi (con i nomi degli autonomi).</p>' +
    '<div class="small muted" style="margin-bottom:4px">Anni da includere</div><div style="display:flex;gap:14px;flex-wrap:wrap;margin-bottom:10px">' + an.map(function (y) { return '<label class="ck" style="display:flex;gap:6px;align-items:center;margin:0;width:auto;color:var(--tx)"><input type="checkbox" data-xy="' + y + '" checked style="width:20px;height:20px;margin:0"> ' + y + '</label>'; }).join('') + '</div>' +
    '<div class="small muted" style="margin-bottom:4px">Quali mesi</div><label class="ck" style="display:flex;gap:8px;align-items:center;margin:0 0 6px;color:var(--tx)"><input type="radio" name="xm" value="tutti" checked style="width:20px;height:20px;margin:0"> Tutti i mesi</label><label class="ck" style="display:flex;gap:8px;align-items:center;margin:0 0 10px;color:var(--tx)"><input type="radio" name="xm" value="ctrl" style="width:20px;height:20px;margin:0"> Solo i mesi che ho controllato io (☑)</label>' +
    '<div class="foot"><button type="button" class="btn sec2" data-act="chiudi">Annulla</button><button type="button" class="btn" data-act="xls-ok">Scarica Excel</button></div>');
}
function creaXls() {
  var c = cur(), anni = Array.prototype.filter.call(document.querySelectorAll('[data-xy]'), function (x) { return x.checked; }).map(function (x) { return x.dataset.xy; }), solo = document.querySelector('[name=xm]:checked').value === 'ctrl';
  if (!anni.length) { toast('Scegli almeno un anno'); return; }
  toast('Preparo il file…');
  caricaExcelJs().then(function (EX) {
    var k = calc(c), cg = num(c.costo_gg), wb = new EX.Workbook(), ws = wb.addWorksheet('Giornate', { views: [{ showGridLines: false }], pageSetup: { paperSize: 9, orientation: 'portrait', fitToPage: true, fitToWidth: 1, fitToHeight: 0, margins: { left: .4, right: .4, top: .5, bottom: .5, header: .2, footer: .2 } } });
    ws.columns = [{ width: 30 }, { width: 40 }, { width: 10 }, { width: 50 }];
    var NAVY = 'FF12264C', BLU = 'FF1D3F9E', AMB = 'FFE8A317', thin = { style: 'thin', color: { argb: 'FFD5DCEB' } }, EUR = '#,##0.00 "€"', GG = 'General';
    function fill(cell, argb) { cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: argb } }; }
    function riga(vals, o) { var r = ws.addRow(vals); o = o || {}; if (o.h) r.height = o.h; r.eachCell({ includeEmpty: true }, function (cl, n) { if (n > 4) return; if (o.fill) fill(cl, o.fill); cl.font = o.font || { name: 'Calibri', size: 11 }; cl.alignment = { vertical: 'middle', horizontal: n >= 3 ? 'right' : 'left', indent: 0 }; if (o.border !== false) cl.border = { bottom: thin }; }); return r; }
    /* intestazione */
    ws.mergeCells('A1:D1'); ws.getCell('A1').value = 'CONTATORE GIORNATE PER DURC DI CONGRUITÀ'; ws.getCell('A1').font = { name: 'Calibri', size: 18, bold: true, color: { argb: 'FFFFFFFF' } }; ws.getCell('A1').alignment = { vertical: 'middle', horizontal: 'left', indent: 1 }; fill(ws.getCell('A1'), NAVY); ws.getRow(1).height = 34;
    ws.mergeCells('A2:D2'); ws.getCell('A2').value = 'Edilizia Crocioni S.N.C. · giornate lavorate per anno e per mese'; ws.getCell('A2').font = { name: 'Calibri', size: 11, color: { argb: 'FFFFFFFF' } }; ws.getCell('A2').alignment = { vertical: 'middle', horizontal: 'left', indent: 1 }; fill(ws.getCell('A2'), BLU); ws.getRow(2).height = 22;
    ws.addRow([]);
    var info = [['Cantiere', c.nome || ''], ['Importo lavori edili', k.imp, EUR], ['Manodopera prevista', Math.round(k.perc * 10000) / 10000 / 100, '0.00%'], ['Mesi inclusi', solo ? 'Solo controllati da me' : 'Tutti i mesi']];
    info.forEach(function (x) { var r = ws.addRow([x[0], x[1]]); ws.mergeCells('B' + r.number + ':C' + r.number); r.getCell(1).font = { name: 'Calibri', size: 11, bold: true, color: { argb: 'FF5A6A8C' } }; r.getCell(2).font = { name: 'Calibri', size: 11, bold: true, color: { argb: NAVY } }; r.getCell(2).alignment = { horizontal: 'left' }; if (x[2]) r.getCell(2).numFmt = x[2]; });
    ws.addRow([]);
    var TG = { dip: 0, tit: 0, aut: 0, nd: 0 }, AUTL = [];
    function totaliBlocco(tit, T, scuro) {
      var bg = scuro ? NAVY : 'FFFFF1CF', fg = scuro ? 'FFFFFFFF' : NAVY, r = riga([tit, 'giorni divisi per categoria (non sommati)', '', ''], { fill: bg, font: { name: 'Calibri', size: 12, bold: true, color: { argb: fg } }, h: 24, border: false });
      r.getCell(2).font = { name: 'Calibri', size: 9, italic: true, color: { argb: scuro ? 'FFB8C4E6' : 'FF8A6D1E' } };
      [['Dipendenti', T.dip, 'FF2F5FD0'], ['Soci', T.tit, 'FFB7950B'], ['Lavoratori autonomi', T.aut, 'FF1E8449']].concat(T.nd ? [['Senza divisione per categoria', T.nd, 'FF8A94AD']] : []).forEach(function (cat) { var q = riga(['', cat[0], cat[1], ''], { fill: scuro ? 'FFEAF0FB' : 'FFFFF8E6', font: { name: 'Calibri', size: 11, bold: true, color: { argb: cat[2] } } }); q.getCell(3).font = { name: 'Calibri', size: 11, bold: true, color: { argb: 'FF1B2540' } }; q.getCell(3).numFmt = GG; });
    }
    anni.forEach(function (y) {
      var ms = (c.mesi || []).filter(function (m) { return String(m.mese).slice(0, 4) === y && (!solo || m.ctrl); }).sort(function (a, b) { return a.mese < b.mese ? -1 : 1; }), TY = { dip: 0, tit: 0, aut: 0, nd: 0 };
      var AY = { y: y, mesi: [] }; AUTL.push(AY);
      var bar = riga(['ANNO ' + y, '', 'Giornate', 'Controllo'], { fill: NAVY, font: { name: 'Calibri', size: 12, bold: true, color: { argb: 'FFFFFFFF' } }, h: 24, border: false });
      if (!ms.length) { riga(['', 'Nessun mese incluso', '', ''], { font: { name: 'Calibri', italic: true, color: { argb: 'FF8A94AD' } } }); return; }
      ms.forEach(function (m) {
        var dt = m.det, gg = num(m.giorn), mn = mesiTxt(m.mese).replace(/ \d{4}$/, '').replace(/^./, function (x) { return x.toUpperCase(); });
        var rm = riga([mn, '', '', m.ctrl ? '✓ Controllato da me' : 'Da controllare'], { fill: 'FFDCE6F7', font: { name: 'Calibri', size: 12, bold: true, color: { argb: NAVY } }, h: 22 });
        rm.getCell(4).font = { name: 'Calibri', size: 11, bold: true, color: { argb: m.ctrl ? 'FF1E8449' : 'FFB9770E' } };
        if (gg === 0) { riga(['', 'Manodopera non presente', '', ''], { font: { name: 'Calibri', italic: true, color: { argb: 'FFB9770E' } } }); return; }
        if (!dt) { TY.nd += gg; var rn = riga(['', 'Giornate (senza divisione per categoria)', gg, ''], { font: { name: 'Calibri', italic: true, color: { argb: 'FF8A94AD' } } }); rn.getCell(3).numFmt = GG; return; } if (false) { riga(['', '', '', ''], { font: { name: 'Calibri', italic: true, color: { argb: 'FF8A94AD' } } }); return; }
        var AM = { mn: mn, nomi: [] }; AY.mesi.push(AM);
        TY.dip += num(dt.dip); TY.tit += num(dt.tit); TY.aut += num(dt.aut);
        [['Dipendenti', dt.dip, 'FF2F5FD0'], ['Soci', dt.tit, 'FFB7950B'], ['Lavoratori autonomi', dt.aut, 'FF1E8449']].forEach(function (cat) {
          var r = riga(['', cat[0], num(cat[1]), ''], { font: { name: 'Calibri', size: 11, bold: true, color: { argb: cat[2] } } }); r.getCell(3).numFmt = GG; r.getCell(3).font = { name: 'Calibri', size: 11, bold: true, color: { argb: 'FF1B2540' } }; if (cat[0] === 'Lavoratori autonomi') { AM.rc = r.number; AM.g = num(cat[1]); }
          var cc = cat[0] === 'Dipendenti' ? 'dip' : cat[0] === 'Soci' ? 'tit' : 'aut', nm = nomiDi(dt, cc);
          if (nm.length) nm.slice().sort(function (a, b) { return num(b.g) - num(a.g); }).forEach(function (p) { var n = riga(['', '      ' + nomeBello(p.n), num(p.g), p.d ? 'giorni: ' + p.d : ''], { font: { name: 'Calibri', size: 10, italic: true, color: { argb: 'FF4A5878' } } }); n.getCell(3).numFmt = GG; n.getCell(2).font = { name: 'Calibri', size: 11, bold: true, color: { argb: 'FF1B2A4E' } }; n.getCell(3).font = { name: 'Calibri', size: 11, bold: true }; n.getCell(4).font = { name: 'Calibri', size: 10, color: { argb: 'FF2E3A59' } }; n.getCell(4).alignment = { vertical: 'middle', horizontal: 'left', wrapText: true }; n.height = Math.max(18, 15 * Math.ceil(String(p.d || '').length / 48)); if (cc === 'aut') AM.nomi.push({ r: n.number, n: nomeBello(p.n), g: num(p.g), d: p.d ? String(p.d) : '' }); });
          else if (num(cat[1]) > 0) riga(['', '      (nomi non inseriti)', '', ''], { font: { name: 'Calibri', size: 10, italic: true, color: { argb: 'FF8A94AD' } } });
        });
      });
      totaliBlocco('TOTALE ' + y, TY); TG.dip += TY.dip; TG.tit += TY.tit; TG.aut += TY.aut; TG.nd += TY.nd; ws.addRow([]);
    });
    if (anni.length > 1) totaliBlocco('TOTALE GENERALE', TG, true);
    /* secondo foglio collegato: solo lavoratori autonomi (le celle sono formule che leggono il foglio «Giornate») */
    var w2 = wb.addWorksheet('Solo autonomi', { views: [{ showGridLines: false }], pageSetup: { paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0, margins: { left: .4, right: .4, top: .5, bottom: .5, header: .2, footer: .2 } } });
    w2.columns = [{ width: 18 }, { width: 38 }, { width: 11 }, { width: 60 }];
    function r2(vals, o) { var r = w2.addRow(vals); o = o || {}; if (o.h) r.height = o.h; r.eachCell({ includeEmpty: true }, function (cl, n) { if (n > 4) return; if (o.fill) fill(cl, o.fill); cl.font = o.font || { name: 'Calibri', size: 11 }; cl.alignment = { vertical: 'middle', horizontal: n === 3 ? 'center' : 'left', wrapText: n === 4 }; if (o.border !== false) cl.border = { bottom: thin }; }); return r; }
    function fx(cell, f, res) { cell.value = { formula: f, result: res }; }
    var t2 = r2(['LAVORATORI AUTONOMI', '', '', ''], { fill: NAVY, font: { name: 'Calibri', size: 14, bold: true, color: { argb: 'FFFFFFFF' } }, h: 28, border: false }); t2.getCell(1).value = 'LAVORATORI AUTONOMI · ' + String(c.nome || 'cantiere');
    r2(['Collegato al foglio «Giornate»: se correggi lì, qui si aggiorna da solo.', '', '', ''], { font: { name: 'Calibri', size: 9, italic: true, color: { argb: 'FF8A94AD' } }, border: false });
    AUTL.forEach(function (ay) {
      var righe = ay.mesi.filter(function (m) { return m.rc && (m.g > 0 || m.nomi.length); });
      var hb = r2(['ANNO ' + ay.y, 'Nome', 'Giornate', 'Giorni presenti'], { fill: NAVY, font: { name: 'Calibri', size: 12, bold: true, color: { argb: 'FFFFFFFF' } }, h: 24, border: false });
      if (!righe.length) { r2(['', 'Nessun lavoratore autonomo', '', ''], { font: { name: 'Calibri', italic: true, color: { argb: 'FF8A94AD' } } }); w2.addRow([]); return; }
      righe.forEach(function (m) {
        var hm = r2([m.mn, '', '', ''], { fill: 'FFDCE6F7', font: { name: 'Calibri', size: 12, bold: true, color: { argb: NAVY } }, h: 22 });
        if (m.nomi.length) m.nomi.forEach(function (p) {
          var q = r2(['', '', '', ''], { h: Math.max(20, 15 * Math.ceil(p.d.length / 62)) });
          fx(q.getCell(2), 'TRIM(Giornate!B' + p.r + ')', p.n); fx(q.getCell(3), 'Giornate!C' + p.r, p.g); fx(q.getCell(4), 'SUBSTITUTE(Giornate!D' + p.r + ',"giorni: ","")', p.d);
          q.getCell(2).font = { name: 'Calibri', size: 12, bold: true, color: { argb: 'FF1B2A4E' } }; q.getCell(3).font = { name: 'Calibri', size: 12, bold: true }; q.getCell(4).font = { name: 'Calibri', size: 11, color: { argb: 'FF2E3A59' } };
        });
        else r2(['', '(nomi non inseriti)', '', ''], { font: { name: 'Calibri', size: 10, italic: true, color: { argb: 'FF8A94AD' } } });
        var tm = r2(['', 'Totale autonomi del mese', '', ''], { fill: 'FFEAF6EE', font: { name: 'Calibri', size: 11, bold: true, color: { argb: 'FF1E8449' } } }); fx(tm.getCell(3), 'Giornate!C' + m.rc, m.g);
      });
      var ta = r2(['TOTALE ' + ay.y, 'Autonomi nell\'anno', '', ''], { fill: 'FFFFF1CF', font: { name: 'Calibri', size: 12, bold: true, color: { argb: NAVY } }, h: 24, border: false });
      fx(ta.getCell(3), 'SUM(' + righe.map(function (m) { return 'Giornate!C' + m.rc; }).join(',') + ')', righe.reduce(function (t, m) { return t + m.g; }, 0)); w2.addRow([]);
    });
    ws.addRow([]); var nt = ws.addRow(['I nomi compaiono per i mesi letti dai PDF o inseriti a mano con nome e giorni.']); nt.getCell(1).font = { name: 'Calibri', size: 9, italic: true, color: { argb: 'FF8A94AD' } };
    if ((c.netti || []).length) {
      var wn = wb.addWorksheet('Autonomi e ditte esterne', { views: [{ showGridLines: false }] }); wn.columns = [{ width: 34 }, { width: 22 }, { width: 14 }, { width: 18 }];
      var hr = wn.addRow(['Ditta / lavoratore', 'Tipo', 'Mese', 'Importo EdilConnect']); hr.eachCell(function (cl) { cl.font = { name: 'Calibri', size: 11, bold: true, color: { argb: 'FFFFFFFF' } }; cl.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: NAVY } }; });
      c.netti.forEach(function (x) { var r = wn.addRow([x.nome || '', x.tipo || '', x.mese ? mesiTxt(x.mese) : '', num(x.imp)]); r.getCell(4).numFmt = EUR; });
      var n1 = 2, n2 = wn.rowCount, tr = wn.addRow(['TOTALE AUTONOMI E DITTE ESTERNE', '', '', { formula: 'SUM(D' + n1 + ':D' + n2 + ')' }]); tr.eachCell(function (cl) { cl.font = { name: 'Calibri', size: 11, bold: true }; }); tr.getCell(4).numFmt = EUR;
    }
    return wb.xlsx.writeBuffer().then(function (buf) {
      var nome = 'Contatore_giornate_DURC_' + String(c.nome || 'cantiere').replace(/[^A-Za-z0-9À-ÿ]+/g, '_').replace(/^_|_$/g, '') + '.xlsx', u = URL.createObjectURL(new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })), a = document.createElement('a');
      a.href = u; a.download = nome; document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(u); a.remove(); }, 4000); chiudi(); toast('Excel scaricato');
    });
  }).catch(function () { toast('Per creare l\'Excel serve la connessione internet'); });
}

/* ---- azioni ---- */
var A = {
  'nt-add': function () { var c = cur(); c.netti = c.netti || []; c.netti.push({ id: uid(), nome: '', tipo: 'Ditta esterna', mese: '', imp: '' }); save(); $('#netti').innerHTML = nettiBox(c); aggiornaRis(); var q = document.querySelectorAll('#netti [data-nt=nome]'); if (q.length) q[q.length - 1].focus(); },
  'nt-del': function (d) { var c = cur(), x = c.netti[+d.v]; window.confermaPass('Eliminare l\'importo di «' + (x.nome || 'senza nome') + '»?', function () { c.netti.splice(+d.v, 1); save(); $('#netti').innerHTML = nettiBox(c); aggiornaRis(); toast('Eliminato'); }, 'Elimina'); },
  nuovo: function () { var c = { id: uid(), nome: '', importo: '', perc: '', costo_gg: '', sigla: '', mesi: [] }; D.cantieri.unshift(c); save(); ui.id = c.id; ui.v = 'scheda'; render(); window.scrollTo(0, 0); var n = $('[data-k=nome]'); if (n) n.focus(); },
  apri: function (d) { ui.id = d.v; ui.v = 'scheda'; render(); window.scrollTo(0, 0); },
  lista: function () { ui.v = 'lista'; ui.selY = null; ui.sel = {}; render(); },
  chiudi: chiudi,
  elimina: function () { var c = cur(); window.confermaPass('Eliminare il conteggio «' + (c.nome || 'senza nome') + '» con tutte le giornate?', function () { D.cantieri = D.cantieri.filter(function (x) { return x.id !== c.id; }); save(); ui.v = 'lista'; render(); toast('Eliminato'); }); },
  modo: function (d) { var c = cur(); if (c.modo === d.v || (d.v === 'perc' && !c.modo)) return; var k = calc(c); if (d.v === 'euro') { c.prev_euro = c.prev_euro || (k.prev ? String(Math.round(k.prev * 100) / 100).replace('.', ',') : ''); } else { c.perc = k.imp && k.prev ? String(Math.round(k.perc * 10000) / 10000).replace('.', ',') : (c.perc || ''); } c.modo = d.v; save(); render(); },
  'sel-on': function (d) { ui.selY = d.v; ui.sel = {}; render(); },
  'sel-off': function () { ui.selY = null; ui.sel = {}; render(); },
  'sel-mese': function (d) { ui.sel = ui.sel || {}; ui.sel[d.v] = !ui.sel[d.v]; render(); },
  'sel-tutti': function (d) { ui.sel = {}; cur().mesi.forEach(function (m) { if (String(m.mese).slice(0, 4) === d.v) ui.sel[m.id] = true; }); render(); },
  'sel-nessuno': function () { ui.sel = {}; render(); },
  'sel-del': function () { var c = cur(), ids = Object.keys(ui.sel || {}).filter(function (k) { return ui.sel[k]; }); if (!ids.length) return; window.confermaPass('Eliminare ' + ids.length + (ids.length === 1 ? ' mese' : ' mesi') + ' di ' + ui.selY + ' dal conteggio «' + (c.nome || 'senza nome') + '»?', function () { c.mesi = c.mesi.filter(function (m) { return ids.indexOf(m.id) < 0; }); save(); ui.selY = null; ui.sel = {}; render(); toast('Eliminati ' + ids.length + (ids.length === 1 ? ' mese' : ' mesi')); }); },
  ctrl: function (d) { var m = cur().mesi.filter(function (x) { return x.id === d.v; })[0]; if (!m) return; m.ctrl = !m.ctrl; save(); render(); },
  'ctrl-box': function (d) { var m = cur().mesi.filter(function (x) { return x.id === d.v; })[0]; if (!m) return; m.ctrl = !m.ctrl; save(); render(); dettaglioMese(d.v); },
  'fa-add': function (d) { var cat = d.cat; ui.fa[cat].push({ n: '', g: '', d: '' }); disegnaFa(cat); var i = document.querySelectorAll('#fm-rows-' + cat + ' [data-fa=n]'); if (i.length) i[i.length - 1].focus(); },
  'fa-day': function (d) { var r = ui.fa[d.cat][+d.i], l = giorniLista(r.d), x = +d.day, p = l.indexOf(x); if (p < 0) l.push(x); else l.splice(p, 1); l.sort(function (a, b) { return a - b; }); r.d = l.join(', '); if (l.length) r.g = String(l.length); disegnaFa(d.cat); },
  'fa-del': function (d) { ui.fa[d.cat].splice(+d.v, 1); disegnaFa(d.cat); },
  'fa-copia': function (d) {
    var cat = d.cat, c = cur(), mese = $('#fm-mese').value, prec = (c.mesi || []).filter(function (x) { return x.mese < mese && nomiDi(x.det, cat).length; }).sort(function (a, b) { return a.mese < b.mese ? 1 : -1; })[0];
    if (!prec) { toast('Nessun mese precedente con i nomi'); return; }
    var gia = ui.fa[cat].map(function (r) { return nomeBello(r.n); }); nomiDi(prec.det, cat).forEach(function (x) { if (gia.indexOf(nomeBello(x.n)) < 0) ui.fa[cat].push({ n: nomeBello(x.n), g: '', d: '' }); });
    disegnaFa(cat); toast('Nomi copiati da ' + mesiTxt(prec.mese) + ': scrivi i giorni di ognuno');
  },
  'ris-pdf': function () { creaPdfRis(); },
  xls: function () { formXls(); },
  'xls-ok': function () { creaXls(); },
  mese: function () { formMese(null); },
  anno: function (d) { ui.anni = ui.anni || {}; ui.anni[d.v] = !ui.anni[d.v]; render(); },
  'det-mese': function (d) { dettaglioMese(d.v); },
  'mod-mese': function (d) { formMese(cur().mesi.filter(function (m) { return m.id === d.v; })[0]); },
  'salva-mese': function (d) {
    var mese = $('#fm-mese').value, g = $('#fm-g').value, v = ['fm-dip', 'fm-tit', 'fm-aut'].map(function (id) { return String($('#' + id).value).trim(); }), haDet = v.some(Boolean), det = { dip: num(v[0]), tit: num(v[1]), aut: num(v[2]), nomi: {} }; CATS.forEach(function (ct) { var nm = (ui.fa[ct[0]] || []).filter(function (r) { return String(r.n).trim(); }).map(function (r) { var gl = giorniLista(r.d); return { n: nomeBello(r.n), g: gl.length ? gl.length : num(r.g), d: gl.join(', ') }; }); if (nm.length) { det.nomi[ct[0]] = nm; det[ct[0]] = nm.reduce(function (t, r) { return t + r.g; }, 0); haDet = true; } });
    if (!mese) { toast('Scegli il mese'); return; }
    if (!String(g).trim()) { if (haDet) g = det.dip + det.tit + det.aut; else { toast('Scrivi le giornate'); return; } }
    var m0 = d.v ? cur().mesi.filter(function (x) { return x.id === d.v; })[0] : null, fonte = m0 && m0.fonte && m0.fonte.indexOf('letto') === 0 ? 'letto dal PDF, corretto a mano' : null;
    salvaMese(d.v, mese, num(g), $('#fm-n').value.trim(), fonte, haDet ? det : null, haDet ? 'inserito a mano' : ''); if (!haDet && d.v) { var mm = cur().mesi.filter(function (x) { return x.id === d.v; })[0]; if (mm) { delete mm.det; delete mm.sel; save(); } }
    chiudi(); render(); toast('Salvato');
  },
  'del-mese': function (d) { window.confermaPass('Eliminare questo mese?', function () { var c = cur(); c.mesi = c.mesi.filter(function (m) { return m.id !== d.v; }); save(); render(); toast('Eliminato'); }); },
  pdf: function () { ui.pdf = null; if (!window.caricaPdfjs || !window.DurcPdf) { toast('Lettore PDF non disponibile'); return; } vistaPdf(); },
  'pdf-sig': function (d) { var c = cur(), sg = sigleScelte(c.sigla), k = String(d.v).toUpperCase(), n = sg.indexOf(k); if (n >= 0) sg.splice(n, 1); else sg.push(k); c.sigla = sg.join(', '); save(); $('#pd-sigla').value = c.sigla; elencoPdf(); },
  'pdf-usa': function (d) { var c = cur(), r = ui.pdf[+d.v]; salvaMese(null, r.a.anno + '-' + r.a.mese, totaleMese(r, c), '', 'letto dal PDF ' + r.nome, detMese(r, c), selTxt(c)); render(); elencoPdf(); toast('Salvato ' + mesiTxt(r.a.anno + '-' + r.a.mese) + ': ' + dec(totaleMese(r, c)) + ' giornate'); },
  'pdf-tutti': function () { var c = cur(), n = 0; (ui.pdf || []).forEach(function (r) { if (r.a && r.a.mese) { salvaMese(null, r.a.anno + '-' + r.a.mese, totaleMese(r, c), '', 'letto dal PDF ' + r.nome, detMese(r, c), selTxt(c)); n++; } }); render(); elencoPdf(); toast('Salvati ' + n + ' mesi'); }
};
document.addEventListener('click', function (e) { var t = e.target.closest('[data-act]'); if (!t) return; var f = A[t.dataset.act]; if (f) { e.preventDefault(); f(t.dataset); } });
document.addEventListener('input', function (e) { var t0 = e.target, c0 = cur(); if (c0 && t0.dataset && t0.dataset.nt) { c0.netti[+t0.dataset.i][t0.dataset.nt] = t0.value; save(); if (t0.dataset.nt === 'imp') $('#nt-tot').textContent = eur(c0.netti.reduce(function (t, x) { return t + num(x.imp); }, 0)); aggiornaRis(); return; } var t = e.target, c = cur(); if (!c || !t.dataset || !t.dataset.k) return; c[t.dataset.k] = t.value; if (t.dataset.k === 'nome') $('#tit').textContent = t.value || 'Senza nome'; save(); aggiornaRis(); });
document.addEventListener('change', function (e) {
  var t = e.target; if (t.dataset && t.dataset.ntFlag) { var cc = cur(); cc.aut_netto = t.checked; save(); aggiornaRis(); return; } if (t.dataset && t.dataset.nt && t.tagName === 'SELECT') { cur().netti[+t.dataset.i].tipo = t.value; save(); return; } if (t.dataset && t.dataset.actChange === 'collega') {
    var c = cur(), a = cantieriApp().filter(function (x) { return x.id === t.value; })[0]; if (!c || !a) return;
    c.cid = a.id; c.nome = (a.campi && a.campi.nome) || c.nome; if (a.campi && a.campi.importo_lavori) c.importo = a.campi.importo_lavori; save(); render(); toast('Dati presi da Cantieri');
  }
});
load(); render();
window.addEventListener('pageshow', function () { load(); if (!$('#modal').hidden) return; render(); });
})();
