/* Lettore del foglio «DURC CONGRUITA'» (tabella persone × giorni). Funziona sul testo del PDF, senza intelligenza artificiale.
   items = [{x, y, w, s}] (posizioni del testo nella pagina, y verso l'alto). */
(function (root) {
'use strict';
var RUOLI = /^(DIPENDENTE|TITOLARE|AUTONOMO)$/i;
var MESI = ['GENNAIO', 'FEBBRAIO', 'MARZO', 'APRILE', 'MAGGIO', 'GIUGNO', 'LUGLIO', 'AGOSTO', 'SETTEMBRE', 'OTTOBRE', 'NOVEMBRE', 'DICEMBRE'];
var ASSENZE = /^(FER|FERIE|MAL|MALATTIA|CIG|CIGO|CIGS|PERM|ROL|INF|INFORTUNIO)$/i;
function cx(it) { return it.x + (it.w || 0) / 2; }
function righe(items, tol) { var o = [], s = items.slice().sort(function (a, b) { return b.y - a.y || a.x - b.x; }); s.forEach(function (it) { var r = o.filter(function (q) { return Math.abs(q.y - it.y) <= tol; })[0]; if (!r) { r = { y: it.y, it: [] }; o.push(r); } r.it.push(it); }); o.forEach(function (r) { r.it.sort(function (a, b) { return a.x - b.x; }); }); return o; }
function analizza(items) {
  items = items.filter(function (i) { return i.s && String(i.s).trim(); }).map(function (i) { return { x: i.x, y: i.y, w: i.w, s: String(i.s).trim() }; });
  var R = righe(items, 2.5), out = { mese: '', anno: '', giorni: [], persone: [], cantieri: [], errori: [] };
  /* mese e anno dal titolo */
  items.forEach(function (i) { var m = /MESE DI\s+([A-ZÀ-Ü]+)\s+(\d{4})/i.exec(i.s); if (m) { var k = MESI.indexOf(m[1].toUpperCase()); if (k >= 0) { out.mese = ('0' + (k + 1)).slice(-2); out.anno = m[2]; } } });
  /* riga dei giorni: la riga con più numeri 1..31 */
  var best = null; R.forEach(function (r) { var d = r.it.filter(function (i) { return /^\d{1,2}$/.test(i.s) && +i.s >= 1 && +i.s <= 31; }); if (!best || d.length > best.d.length) best = { r: r, d: d }; });
  if (!best || best.d.length < 20) { out.errori.push('Non trovo la riga con i giorni del mese.'); return out; }
  var col = best.d.map(function (i) { return { g: +i.s, x: cx(i) }; }).sort(function (a, b) { return a.x - b.x; }); out.giorni = col.map(function (c) { return c.g; });
  function giornoDi(x) { var b = null, dm = 1e9; col.forEach(function (c) { var d = Math.abs(c.x - x); if (d < dm) { dm = d; b = c; } }); return dm <= 16 ? b.g : null; }
  /* righe delle persone */
  var rolePersona = [];
  R.forEach(function (r) { var ru = r.it.filter(function (i) { return RUOLI.test(i.s); })[0]; if (!ru) return; var nome = r.it.filter(function (i) { return i.x < ru.x - 2; }).map(function (i) { return i.s; }).join(' '); rolePersona.push({ y: r.y, ruolo: ru.s.toUpperCase(), nome: nome, xr: ru.x + (ru.w || 0) }); });
  var ymin = rolePersona.length ? Math.min.apply(null, rolePersona.map(function (p) { return p.y; })) : 0;
  rolePersona.forEach(function (p) {
    var celle = {}, cel = items.filter(function (i) { return Math.abs(i.y - p.y) <= 3.2 && i.x > p.xr + 2; });
    cel.forEach(function (i) { var g = giornoDi(cx(i)); if (g == null) return; (celle[g] = celle[g] || []).push(i); });
    var c2 = {}; Object.keys(celle).forEach(function (g) { c2[g] = celle[g].sort(function (a, b) { return a.x - b.x; }).map(function (i) { return i.s; }).join(' '); });
    out.persone.push({ nome: p.nome, ruolo: p.ruolo, celle: c2 });
  });
  /* tabella dei cantieri (nome, sigla, CNCE) sotto le persone */
  var codice = /^(SISMA|CNCE\s*C?\d{6,}|CNCEC\d+|\d{9,10})/i;
  R.forEach(function (r) {
    if (r.y >= ymin - 4) return;
    var cod = r.it.filter(function (i) { return codice.test(i.s) || /SISMA|\d{9,10}/.test(i.s); });
    var nonCod = r.it.filter(function (i) { return cod.indexOf(i) < 0 && i.x < 520; });
    if (nonCod.length >= 2) { var nome = nonCod[0].s, sig = nonCod[1].s; if (/^[A-Z0-9.\s]{1,10}$/.test(sig) && !/SIGLA|CNCE|LEGENDA|CANTIER/i.test(nome + sig)) out.cantieri.push({ sigla: sig.replace(/\s+/g, ' '), nome: nome, cnce: cod.map(function (i) { return i.s; }).join(' ') }); }
  });
  return out;
}
/* conta le giornate per sigla e per categoria. Una cella «SIGLA 4 ORE» vale 4/8 di giornata. */
function conta(a, oreGiorno) {
  oreGiorno = oreGiorno || 8; var T = {}, ass = { ferie: 0, malattia: 0, cig: 0, altro: 0 };
  a.persone.forEach(function (p) {
    Object.keys(p.celle).forEach(function (g) {
      var t = p.celle[g].replace(/\s+/g, ' ').trim(), ore = /(\d+(?:[.,]\d+)?)\s*ORE/i.exec(t), v = 1; if (ore) { v = parseFloat(ore[1].replace(',', '.')) / oreGiorno; t = t.replace(/(\d+(?:[.,]\d+)?)\s*ORE/i, '').trim(); }
      if (!t) return;
      if (ASSENZE.test(t)) { if (/^FER/i.test(t)) ass.ferie += v; else if (/^MAL/i.test(t)) ass.malattia += v; else if (/^CIG/i.test(t)) ass.cig += v; else ass.altro += v; return; }
      var k = T[t] = T[t] || { dip: 0, tit: 0, aut: 0, nomi: { dip: {}, tit: {}, aut: {} } }, cat = p.ruolo === 'DIPENDENTE' ? 'dip' : p.ruolo === 'TITOLARE' ? 'tit' : 'aut'; k[cat] += v; k.nomi[cat][p.nome] = (k.nomi[cat][p.nome] || 0) + v;
    });
  });
  return { sigle: T, assenze: ass };
}
var API = { analizza: analizza, conta: conta };
if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.DurcPdf = API;
})(typeof window !== 'undefined' ? window : this);
