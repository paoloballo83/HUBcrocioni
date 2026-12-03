/* Lettura a regole (senza AI) di PSC e POS generati con CerTus. Funziona su pagine {items:[{s,x,y}]} di pdf.js. */
(function (root) {
'use strict';
function norm(s) { return String(s || '').replace(/[\u0080-\u009f\uFFFD]/g, '').replace(/\s+/g, ' ').trim(); }
function up(s) { return norm(s).toUpperCase(); }

/* pagine pdf.js -> righe [{p, y, t, it:[{s,x}]}], tolto il piè di pagina */
function righe(pagine) {
  var out = [];
  pagine.forEach(function (items, pi) {
    var its = items.filter(function (i) { return String(i.s).trim(); }).sort(function (a, b) { return b.y - a.y || a.x - b.x; });
    var gr = []; its.forEach(function (i) { var g = gr[gr.length - 1]; if (g && Math.abs(g.y - i.y) <= 3.2) g.it.push(i); else gr.push({ y: i.y, it: [i] }); });
    var L = gr.map(function (g) {
      var it = g.it.sort(function (a, b) { return a.x - b.x; }), t = '';
      it.forEach(function (i, n) { if (n) { var p = it[n - 1], gap = i.x - (p.x + (p.w || 0)); t += gap < 1.2 && !/^\s/.test(i.s) && !/\s$/.test(p.s) ? '' : ' '; } t += i.s; });
      return { p: pi + 1, y: g.y, t: norm(t), it: it };
    });
    var pagY = null; L.forEach(function (l) { if (/(^|\s)Pag\.\s*\d+\s*$/.test(l.t)) pagY = l.y; });
    if (pagY !== null) L = L.filter(function (l) { return Math.abs(l.y - pagY) > 16; });
    L.forEach(function (l) { out.push(l); });
  });
  return out;
}
function pos(L, re, da) { for (var i = da || 0; i < L.length; i++) if (re.test(L[i].t)) return i; return -1; }
function testo(L, a, b) { return L.slice(a, b).map(function (l) { return l.t; }).join('\n'); }
function paragrafo(L, a, b) { return L.slice(a, b).map(function (l) { return l.t; }).join(' ').replace(/\s+/g, ' ').trim(); }
function kv(L, a, b) { var o = {}; for (var i = a; i < b && i < L.length; i++) { var m = L[i].t.match(/^([A-Za-zÀ-ú\/\.\- ']{3,45}):\s*(.*)$/); if (m) o[norm(m[1])] = norm(m[2]); } return o; }

/* sezioni con titolo a inizio pagina */
var TIT = { lavoro: /^LAVORO$/, committenti: /^COMMITTENTI$/, responsabili: /^RESPONSABILI$/, imprese: /^IMPRESE$|^DATI IDENTIFICATIVI IMPRESA ESECUTRICE$/, lavorazioni: /^LAVORAZIONI e loro INTERFERENZE$|^Descrizione delle attività di cantiere/, rischi: /^RISCHI individuati nelle Lavorazioni/i, attrezzature: /^ATTREZZATURE utilizzate nelle Lavorazioni/i, macchine: /^MACCHINE utilizzate nelle Lavorazioni/i, potenza: /^POTENZA SONORA/i, indice: /^INDICE$/ };
function sezioni(L) {
  var ix = {}; Object.keys(TIT).forEach(function (k) { for (var i = 0; i < L.length; i++) if (TIT[k].test(L[i].t) && !(ix[k] >= 0)) { ix[k] = i; } });
  return ix;
}

function intestazione(L) {
  var o = {}, i = pos(L, /^OGGETTO:/); if (i >= 0) { var f = pos(L, /^(Macerata|[A-Z][a-zà-ú]+),\s*\d\d\/\d\d\/\d{4}|^COMMITTENTE:|^CANTIERE:/, i + 1); o.oggetto = norm(L[i].t.replace(/^OGGETTO:\s*/, '') + ' ' + L.slice(i + 1, f > 0 ? f : i + 3).map(function (l) { return l.t; }).join(' ')); }
  var c = pos(L, /^COMMITTENTE:/); if (c >= 0) o.committente = norm(L[c].t.replace(/^COMMITTENTE:\s*/, '')).replace(/\.$/, '');
  var k = pos(L, /^CANTIERE:/); if (k >= 0) o.cantiere = norm(L[k].t.replace(/^CANTIERE:\s*/, ''));
  var d = pos(L, /\d\d\/\d\d\/\d{4}\s*$/); if (d >= 0) { var m = L[d].t.match(/(\d\d\/\d\d\/\d{4})/); o.data = m[1]; }
  return o;
}
function lavoro(L, ix) {
  if (!(ix.lavoro >= 0)) return {};
  var fine = pos(L, /^(COMMITTENTI|DATI COMMITTENTE)/, ix.lavoro + 1); var kvs = kv(L, ix.lavoro, fine > 0 ? fine : ix.lavoro + 40);
  var og = pos(L, /^OGGETTO:/, ix.lavoro), imp = pos(L, /^Importo presunto/, ix.lavoro);
  if (og >= 0) kvs['OGGETTO'] = norm(L[og].t.replace(/^OGGETTO:\s*/, '') + ' ' + L.slice(og + 1, imp > 0 ? imp : og + 3).map(function (l) { return l.t; }).join(' '));
  return kvs;
}
function committenti(L, ix) {
  if (!(ix.committenti >= 0)) return {};
  var fine = pos(L, /^(RESPONSABILI|DATI IDENTIFICATIVI)/, ix.committenti + 1); return kv(L, ix.committenti, fine > 0 ? fine : ix.committenti + 25);
}
var RUOLI = [['progettista', /^Progettista:$/], ['dl', /^Direttore dei [Ll]avori:$/], ['rl', /^Responsabile dei [Ll]avori:$/], ['csp', /^Coordinatore [Ss]icurezza in fase di progettazione:$/], ['cse', /^Coordinatore [Ss]icurezza in fase di esecuzione:$/], ['rspp', /^Responsabile servizio PP:$/], ['medico', /^Medico [Cc]ompetente:$/], ['ps', /^Addetto al primo soccorso:$/], ['antincendio', /^Addetto al servizio antincendio:$/], ['evacuazione', /^Addetto all'evacuazione:$/], ['emergenze', /^Addetto alla gestione delle emergenze:$/]];
function responsabili(L, ix) {
  var out = {}; if (!(ix.responsabili >= 0)) return out;
  var fine = L.length; ['imprese', 'lavorazioni', 'rischi'].forEach(function (k) { if (ix[k] > ix.responsabili && ix[k] < fine) fine = ix[k]; });
  var fine2 = pos(L, /^(Numero e relative qualifiche|IMPRESE$|ORGANIGRAMMA|DOCUMENTAZIONE)/, ix.responsabili + 1); if (fine2 > 0 && fine2 < fine) fine = fine2;
  var punti = []; for (var i = ix.responsabili; i < fine; i++) RUOLI.forEach(function (r) { if (r[1].test(L[i].t)) punti.push([r[0], i]); });
  punti.forEach(function (pt, n) { var f = n + 1 < punti.length ? punti[n + 1][1] : fine; out[pt[0]] = kv(L, pt[1] + 1, f); });
  return out;
}

/* elenco lavorazioni dall'indice (livello: (fase)/(sottofase) se presente) */
function nomiIndice(L, ix) {
  if (!(ix.indice >= 0)) return [];
  var a = pos(L, /^Lavorazioni e loro interferenze|^Descrizione delle attività di cantiere/, ix.indice); if (a < 0) return [];
  var b = pos(L, /^(Rischi individuati|RISCHI individuati)/i, a + 1); if (b < 0) b = Math.min(L.length, a + 200);
  var out = [];
  for (var i = a + 1; i < b; i++) {
    if (!/\bpag\.?\s*\d*\s*$/.test(L[i].t)) { if (out.length) break; else continue; }
    var t = L[i].t.replace(/^[•\-\s]+/, '').replace(/\s+pag\.?\s*\d*\s*$/, '').trim(); if (!t) continue;
    var lv = 0, m = t.match(/\((sotto)?fase\)\s*$/); if (m) { lv = m[1] ? 2 : 1; t = t.replace(/\s*\((sotto)?fase\)\s*$/, ''); }
    out.push({ nome: t, lv: lv });
  }
  return out;
}
function simile(a, b) {
  var A = norm(a).toLowerCase().split(/[^a-zà-ú0-9]+/).filter(Boolean), B = norm(b).toLowerCase().split(/[^a-zà-ú0-9]+/).filter(Boolean); if (A.length < 3 || B.length < 3) return false;
  var c = 0; A.forEach(function (w) { if (B.indexOf(w) >= 0) c++; }); return c / Math.max(A.length, B.length) >= 0.8;
}
function chiave(s) { return String(s || '').toLowerCase().replace(/[^a-z0-9àèéìòù]/g, ''); }
function rischiColonne(L, a, b) {
  var cols = null;
  for (var i = a; i < b; i++) if (/\[P\d+ x E\d+\]/.test(L[i].t)) { cols = L[i].it.map(function (x) { return x.x; }); break; }
  if (!cols) { var tt = []; for (var j = a; j < b; j++) tt.push(L[j].t); return tt.join(' ').split(/\s{2,}|;/).map(norm).filter(Boolean); }
  cols = cols.slice().sort(function (x, y) { return x - y; });
  var txt = cols.map(function () { return ''; });
  for (var k = a; k < b; k++) L[k].it.forEach(function (it) {
    if (/\[P\d+ x E\d+\]/.test(it.s)) return;
    var c = 0; cols.forEach(function (cx, n) { if (it.x >= cx - 3) c = n; }); txt[c] += (txt[c] ? ' ' : '') + it.s;
  });
  return txt.map(norm).filter(Boolean);
}
function elenco(L, a, b) { var o = []; for (var i = a; i < b; i++) { var m = L[i].t.match(/^\d+\)\s*(.+?)[;.]?\s*$/); if (m) o.push(norm(m[1])); } return o; }
function lavorazioni(L, ix) {
  var nomi = nomiIndice(L, ix); if (!nomi.length) return [];
  var fine = ix.rischi > ix.lavorazioni ? ix.rischi : L.length, inizi = [], da = ix.lavorazioni;
  nomi.forEach(function (n) {
    var k = chiave(n.nome), trovato = -1;
    for (var i = da; i < fine && trovato < 0; i++) {
      var c1 = chiave(L[i].t), c2 = chiave(L[i].t + (L[i + 1] ? L[i + 1].t : '')), c3 = chiave(L[i].t + (L[i + 1] ? L[i + 1].t : '') + (L[i + 2] ? L[i + 2].t : ''));
      if ((c1 === k || c2 === k || c3 === k || simile(L[i].t, n.nome)) && /^(.*)$/.test(L[i].t)) { // il titolo è seguito dalla descrizione e poi da LAVORATORI:
        var seg = pos(L, /^LAVORATORI:|^Lavoratori impegnati:/, i); var next = pos(L, /^[A-ZÀ-Ú]/, i + 1);
        if (seg >= 0 && seg - i <= 8) trovato = i;
      }
    }
    inizi.push(trovato); if (trovato >= 0) da = trovato + 1;
  });
  var out = [];
  nomi.forEach(function (n, idx) {
    var a = inizi[idx]; if (a < 0) { out.push({ nome: n.nome, lv: n.lv, mancante: true }); return; }
    var b = fine; for (var j = idx + 1; j < nomi.length; j++) if (inizi[j] >= 0) { b = inizi[j]; break; }
    var lav = pos(L, /^LAVORATORI:|^Lavoratori impegnati:/, a); if (lav < 0 || lav >= b) lav = b;
    var o = { nome: n.nome, lv: n.lv, pagina: L[a].p };
    var t0 = a + 1; var tk = chiave(n.nome), ac = chiave(L[a].t); while (t0 < lav && ac.length < tk.length) { ac += chiave(L[t0].t); t0++; }
    o.descr = paragrafo(L, t0, lav);
    var mis = pos(L, /^Misure Preventive e Protettive, aggiuntive/, lav); if (mis < 0 || mis > b) mis = b;
    o.lavoratori = L.slice(lav + 1, mis).map(function (l) { return l.t.replace(/^\d+\)\s*/, '').replace(/;$/, ''); }).filter(Boolean);
    var dpi = pos(L, /^(PRESCRIZIONI ORGANIZZATIVE:|Sono forniti:|Devono essere forniti:)/, mis); var rif = pos(L, /^RIFERIMENTI NORMATIVI:/, mis); var rl = pos(L, /^Rischi a cui è esposto il lavoratore:/, mis);
    var rEnd = (rif > 0 && rif < b) ? rif : (rl > 0 && rl < b ? rl : b);
    var dpiI = pos(L, /^(Sono forniti:|Devono essere forniti:)/, mis); if (dpiI >= 0 && dpiI < b) o.dpi = paragrafo(L, dpiI, rEnd).replace(/^(Sono|Devono essere) forniti:\s*/, '');
    var dl = pos(L, /^a\) DPI:/, mis); if (dl >= 0 && dl < b) o.dpiTitolo = L[dl].t.replace(/^a\)\s*DPI:\s*/, '').replace(/;$/, '');
    var me = pos(L, /^MACCHINE E ATTREZZI:|^Macchine utilizzate:|^Attrezzi utilizzati dal lavoratore:/, mis);
    var rg = pos(L, /^Rischi generati dall'uso di macchine e attrezzi:/, mis);
    if (rl >= 0 && rl < b) { var rlEnd = me > rl && me < b ? me : (rg > rl && rg < b ? rg : b); o.rischiLav = rischiColonne(L, rl + 1, rlEnd); }
    if (me >= 0 && me < b) { var meEnd = rg > me && rg < b ? rg : b; var el = elenco(L, me + 1, meEnd); o.macchineAttrezzi = el; }
    if (rg >= 0 && rg < b) o.rischiMA = paragrafo(L, rg + 1, b);
    out.push(o);
  });
  return out;
}


/* ---- rischi e misure ---- */
function vocabRischi(L, ix) {
  if (!(ix.rischi >= 0)) return [];
  var a = ix.rischi, b = pos(L, /^RISCHIO:/, a); if (b < 0) b = a + 12;
  var t = L.slice(a + 1, b).map(function (l) { return l.t; }).join(' ');
  return t;
}
function paragrafi(righeT) {
  var out = [], cur = '';
  righeT.forEach(function (t) {
    var nuovo = cur && /[.:;]$/.test(cur) && /^[A-ZÀ-Ú][^.:;]{2,70}\.\s/.test(t);
    if (nuovo) { out.push(cur); cur = t; } else cur = cur ? cur + ' ' + t : t;
  });
  if (cur) out.push(cur);
  return out.map(function (p) { var m = p.match(/^([A-ZÀ-Ú][^.:;]{2,70})\.\s+(.*)$/); return m ? { titolo: norm(m[1]), testo: norm(m[2]) } : { titolo: '', testo: norm(p) }; });
}
function rischiMisure(L, ix) {
  if (!(ix.rischi >= 0)) return [];
  var fine = L.length; ['attrezzature', 'macchine', 'potenza'].forEach(function (k) { if (ix[k] > ix.rischi && ix[k] < fine) fine = ix[k]; });
  var teste = []; for (var i = ix.rischi; i < fine; i++) { var m = L[i].t.match(/^RISCHIO:\s*"?(.+?)"?\s*$/); if (m) teste.push([i, norm(m[1])]); }
  var out = [];
  teste.forEach(function (h, n) {
    var a = h[0] + 1, b = n + 1 < teste.length ? teste[n + 1][0] : fine, r = { rischio: h[1], gruppi: [] }, gi = [];
    for (var j = a; j < b; j++) if (/^[a-z]\)\s+Nelle (lavorazioni|macchine|attrezzi)/.test(L[j].t)) gi.push(j);
    gi.forEach(function (g, k) {
      var gb = k + 1 < gi.length ? gi[k + 1] : b, grp = { lavorazioni: [], macchine: [], attrezzi: [], blocchi: [] };
      var head = [], j = g;
      while (j < gb && !/^(PRESCRIZIONI|Misure tecniche|Dispositivi di protezione|Fascia di appartenenza|Misure generali|Organizzazione del lavoro)/.test(L[j].t) && !/^[A-ZÀ-Ú][^.:;]{2,70}\.\s/.test(L[j].t.replace(/^[a-z]\)\s+/, '')) || (j === g && j < gb)) { head.push(L[j].t); j++; if (j >= gb) break; if (/^(PRESCRIZIONI|Misure tecniche|Dispositivi di protezione|Fascia di appartenenza)/.test(L[j].t)) break; }
      var ht = norm(head.join(' ').replace(/^[a-z]\)\s+/, ''));
      var seg = ht.split(/Nelle (?=lavorazioni:|macchine:|attrezzi:)/).filter(Boolean);
      seg.forEach(function (sg) { var mm = sg.match(/^(lavorazioni|macchine|attrezzi):\s*(.*)$/); if (!mm) return; var nomi = mm[2].split(/;\s*/).map(norm).filter(Boolean).map(function (x) { return x.replace(/\.$/, ''); }); grp[mm[1] === 'lavorazioni' ? 'lavorazioni' : mm[1]].push.apply(grp[mm[1] === 'lavorazioni' ? 'lavorazioni' : mm[1]], nomi); });
      var corpo = L.slice(j, gb).map(function (l) { return l.t; }), blocco = null;
      corpo.forEach(function (t) {
        if (/^(PRESCRIZIONI ESECUTIVE|PRESCRIZIONI ORGANIZZATIVE|Misure tecniche e organizzative|Dispositivi di protezione individuale|Fascia di appartenenza)/.test(t)) { blocco = { tipo: t.replace(/:.*$/, ''), righe: [], extra: t.indexOf(':') >= 0 ? norm(t.replace(/^[^:]*:\s*/, '')) : '' }; grp.blocchi.push(blocco); if (/^Fascia di appartenenza/.test(t)) { blocco.tipo = 'Fascia di appartenenza'; blocco.righe.push(t.replace(/^Fascia di appartenenza\.?\s*/, '')); } return; }
        if (!blocco) { blocco = { tipo: '', righe: [] }; grp.blocchi.push(blocco); }
        blocco.righe.push(t);
      });
      grp.blocchi.forEach(function (bl) { bl.voci = paragrafi(bl.righe); });
      r.gruppi.push(grp);
    });
    out.push(r);
  });
  return out;
}


/* ---- schede attrezzi / macchine ---- */
function schede(L, ix, tipo) {
  var a = ix[tipo === 'attrezzo' ? 'attrezzature' : 'macchine'];
  if (!(a >= 0)) return [];
  var fine = L.length; ['attrezzature', 'macchine', 'potenza', 'indice'].forEach(function (k) { if (ix[k] > a && ix[k] < fine) fine = ix[k]; });
  var isT = function (t) { return t.length > 2 && t.length < 90 && t === t.toUpperCase() && /[A-ZÀ-Ú]{3}/.test(t) && !/^(PRESCRIZIONI|RIFERIMENTI|RISCHIO|LAVORATORI|MISURE|DEVONO)/.test(t) && !/^\d/.test(t) && !/^(ATTREZZATURE|MACCHINE) UTILIZZATE/.test(t); };
  var idx = []; for (var i = a + 1; i < fine; i++) if (isT(L[i].t)) idx.push(i);
  // unisce titoli su due righe consecutive
  var gr = []; idx.forEach(function (i) { if (gr.length && gr[gr.length - 1].fine === i - 1) { gr[gr.length - 1].t += ' ' + L[i].t; gr[gr.length - 1].fine = i; } else gr.push({ i: i, t: L[i].t, fine: i }); });
  return gr.map(function (g, n) {
    var b = n + 1 < gr.length ? gr[n + 1].i : fine, righe = L.slice(g.fine + 1, b).map(function (l) { return l.t; });
    var iR = righe.findIndex(function (t) { return /^Rischi generati dall'uso/.test(t); }), iM = righe.findIndex(function (t) { return /^Misure Preventive e Protettive relative/.test(t); });
    var descr = norm(righe.slice(0, iR < 0 ? righe.length : iR).join(' '));
    var rischi = iR < 0 ? [] : righe.slice(iR + 1, iM < 0 ? righe.length : iM).map(function (t) { return norm(t.replace(/^\d+\)\s*/, '').replace(/;$/, '')); }).filter(Boolean);
    var misure = iM < 0 ? [] : righe.slice(iM + 1);
    return { nome: norm(g.t), tipo: tipo, descr: descr, rischi: rischi, misure: misure };
  });
}
function potenza(L, ix) {
  if (!(ix.potenza >= 0)) return [];
  var fine = ix.indice > ix.potenza ? ix.indice : L.length, out = [], cur = '';
  var re = /(\d{2,3}\.\d)\s+(\d+-\(IEC-\d+\)-RPO-\d+)\s*$/;
  for (var i = ix.potenza + 4; i < fine; i++) { cur += (cur ? ' ' : '') + L[i].t; var m = cur.match(re); if (m) { out.push({ testo: norm(cur.replace(re, '')), db: parseFloat(m[1]), scheda: m[2] }); cur = ''; } }
  return out;
}



/* ---- separa i rischi uniti in una cella (usa il vocabolario dei rischi del documento) ---- */
function dividiRischi(voci, vocab) {
  var V = vocab.slice().sort(function (a, b) { return b.length - a.length; }), out = [];
  voci.forEach(function (v) {
    var t = norm(v), res = [], guard = 0;
    while (t && guard++ < 12) { var m = V.filter(function (x) { return t.toLowerCase().indexOf(x.toLowerCase()) === 0; })[0]; if (!m) break; res.push(m); t = norm(t.slice(m.length)); }
    if (res.length && !t) res.forEach(function (r) { if (out.indexOf(r) < 0) out.push(r); }); else if (out.indexOf(norm(v)) < 0) out.push(norm(v));
  });
  return out;
}

/* ---- analisi completa di un documento CerTus (PSC) ---- */
function analizza(pagine) {
  var L = righe(pagine), ix = sezioni(L), lv = lavoro(L, ix), cm = committenti(L, ix), rp = responsabili(L, ix), h = intestazione(L);
  var P = potenza(L, ix); P.forEach(function (p) { p.testo = p.testo.replace(/^dB\(A\)\s*/, ''); });
  var cp = capitoliPsc(L, ix); var pulisci = function (o) { return JSON.parse(JSON.stringify(o).replace(/[\u0080-\u009f\uFFFD]/g, '')); }; var RM = rischiMisure(L, ix), AT = schede(L, ix, 'attrezzo'), MA = schede(L, ix, 'macchina'); var vocab = []; RM.forEach(function (r) { vocab.push(r.rischio); }); AT.concat(MA).forEach(function (x) { x.rischi.forEach(function (r) { if (vocab.indexOf(r) < 0) vocab.push(r); }); }); var LV = lavorazioni(L, ix); LV.forEach(function (l) { l.rischiLav = dividiRischi(l.rischiLav || [], vocab); }); return pulisci({ imprese: cp.imprese, capitoli: cp.capitoli, intestazione: h, lavoro: lv, committente: cm, responsabili: rp, lavorazioni: LV, rischi: RM, attrezzi: AT, macchine: MA, potenza: P, pagine: pagine.length });
}


/* ---- capitoli descrittivi del PSC (contesto, organizzazione, documentazione, imprese…) ---- */
var TITCAP = /^(DATI IMPRESA:|ORGANIGRAMMA DEL CANTIERE|DOCUMENTAZIONE$|DESCRIZIONE DEL CONTESTO|DESCRIZIONE SINTETICA DELL'OPERA|AREA DEL CANTIERE$|CARATTERISTICHE AREA DEL CANTIERE|FATTORI ESTERNI|RISCHI CHE LE LAVORAZIONI|DESCRIZIONE CARATTERISTICHE IDROGEOLOGICHE|ORGANIZZAZIONE DEL CANTIERE|SEGNALETICA GENERALE|LAVORAZIONI e loro INTERFERENZE)/;
function capitoliPsc(L, ix) {
  if (!(ix.imprese >= 0)) return { imprese: [], capitoli: [] };
  var fine = ix.lavorazioni > ix.imprese ? ix.lavorazioni : L.length, imprese = [], capitoli = [], cur = null, im = null;
  var uno = function (t) { var m = t.match(/^([^:]{2,45}):\s*(.*)$/); return m; };
  for (var i = ix.imprese + 1; i < fine; i++) {
    var t = L[i].t;
    if (/^DATI IMPRESA:/.test(t)) { im = {}; imprese.push(im); cur = null; continue; }
    if (TITCAP.test(t) && !/^DATI IMPRESA/.test(t)) { im = null; if (/^(DESCRIZIONE DEL CONTESTO)/.test(t)) { var j = i; var tt = t; while (j + 1 < fine && /^COLLOCATA|^L'AREA/.test(L[j + 1].t) && L[j + 1].t === L[j + 1].t.toUpperCase()) { tt += ' ' + L[j + 1].t; j++; } t = tt; i = j; } else if (/^RISCHI CHE LE LAVORAZIONI/.test(t) && /^L'AREA/.test(L[i + 1].t)) { t += ' ' + L[i + 1].t; i++; } else if (/^FATTORI ESTERNI/.test(t) && i + 1 < fine && /CANTIERE$/.test(L[i + 1].t) === false && L[i + 1].t === L[i + 1].t.toUpperCase() && /^[A-Z ]+$/.test(L[i + 1].t)) { } cur = { titolo: norm(t.replace(/:$/, '')), righe: [] }; capitoli.push(cur); continue; }
    if (im) { var m = uno(t); if (m && m[2]) im[norm(m[1])] = norm(m[2]); else if (/^\d[\d ]{6,}$/.test(t)) im['Telefono'] = t; else if (/^Indirizzo\s+\S/.test(t)) im['Indirizzo'] = norm(t.replace(/^Indirizzo\s+/, '')); continue; }
    if (cur) { if (/^\(punto .*Allegato XV/.test(t) || /^Individuazione, analisi e valutazione/.test(t) || /^Scelte progettuali ed organizzative/.test(t)) continue; cur.righe.push(t); }
  }
  capitoli.forEach(function (c) {
    var out = [], p = '';
    c.righe.forEach(function (t) { if (/^- /.test(t) || /^[A-ZÀ-Ú][^.]{1,60}:$/.test(t)) { if (p) out.push(p); p = t; } else if (/tel\.?\s*[\d ]+$/.test(t) && !p) out.push(t); else if (/tel\.?\s*[\d ]+$/.test(t)) { out.push(p + ' ' + t); p = ''; } else p = p ? p + ' ' + t : t; });
    if (p) out.push(p); c.paragrafi = out.map(norm).filter(Boolean); delete c.righe;
  });
  return { imprese: imprese, capitoli: capitoli };
}

root.CertusBase = { capitoliPsc: capitoliPsc, analizza: analizza, schede: schede, potenza: potenza, rischiMisure: rischiMisure, nomiIndice: nomiIndice, lavorazioni: lavorazioni, norm: norm, up: up, righe: righe, pos: pos, testo: testo, paragrafo: paragrafo, kv: kv, sezioni: sezioni, intestazione: intestazione, lavoro: lavoro, committenti: committenti, responsabili: responsabili };
if (typeof module !== 'undefined') module.exports = root.CertusBase;
})(typeof window !== 'undefined' ? window : global);
