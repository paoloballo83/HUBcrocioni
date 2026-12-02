/* Dati aziendali in un solo posto: capofila (Edilizia Crocioni), soci, dipendenti, lavoratori autonomi, ditte esterne.
   Serve per estrarli in qualsiasi momento (Excel/JSON) e, in seguito, per compilare i modelli Word con i segnaposto. */
(function () {
'use strict';
function leggi(k) { try { return JSON.parse(localStorage.getItem(k)) || {}; } catch (e) { return {}; } }
function slug(s) { return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, ''); }
function fmtData(v) { var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v || ''); return m ? m[3] + '/' + m[2] + '/' + m[1] : (v || ''); }
var DATE = { nascita: 1, assunzione: 1 };
var ETICHETTE = {
  ditta: 'Nome della ditta', nome: 'Nome e cognome', cognome: 'Cognome', cf: 'Codice fiscale', piva: 'Partita IVA', nascita: 'Data di nascita', luogo_nascita: 'Luogo di nascita', indirizzo: 'Indirizzo', sede: 'Sede legale',
  comune: 'CAP, comune e provincia', telefono: 'Telefono', email: 'E-mail', pec: 'PEC', cciaa: 'Iscrizione CCIAA / REA', ateco: 'Codice ATECO', inps: 'Posizione INPS / INAIL', iban: 'IBAN',
  referente: 'Referente / legale rappresentante', ccnl: 'CCNL applicato', cassa: 'Cassa edile', mansione: 'Mansione', assunzione: 'Data di assunzione', livello: 'Livello / qualifica', matricola: 'Matricola', note: 'Note', residenza: 'Residenza'
};
/* tutti i soggetti con i loro dati */
function soggetti() {
  var A = leggi('archivio_ditta_v1'), P = leggi('personale_v1'), out = [], i;
  /* capofila */
  var c = { tipo: 'ditta', gruppo: 'Edilizia Crocioni (capofila)', id: 'ditta', nome: 'Edilizia Crocioni snc', campi: {} };
  (Array.isArray(A.ditta) ? A.ditta : []).forEach(function (x) { if (x && x.label && x.value) c.campi[slug(x.label)] = { etichetta: x.label, valore: String(x.value) }; });
  (Array.isArray(A.iban) ? A.iban : []).forEach(function (x, n) { var l = x && (x.banca || x.label), v = x && (x.iban || x.value); if (l && v) c.campi['iban_' + (slug(l) || n)] = { etichetta: 'IBAN ' + l, valore: String(v) }; });
  if (c.campi.ragione_sociale) c.nome = c.campi.ragione_sociale.valore;
  out.push(c);
  /* soci / legali rappresentanti */
  var lg = A.legali || {};
  (Array.isArray(lg.persone) ? lg.persone : []).forEach(function (x) {
    var s = { tipo: 'socio', gruppo: 'Soci', id: x.id, nome: x.nome || '', campi: {}, legale: lg.sel === x.id };
    ['nascita', 'cf', 'residenza'].forEach(function (k) { if (x[k]) s.campi[slug(ETICHETTE[k])] = { etichetta: ETICHETTE[k], valore: DATE[k] ? fmtData(x[k]) : String(x[k]) }; });
    out.push(s);
  });
  var mk = function (tipo, gruppo, lista, doc) {
    (Array.isArray(lista) ? lista : []).forEach(function (x) {
      var s = { tipo: tipo, gruppo: gruppo, id: x.id, nome: x.nome || '', campi: {}, documenti: [] };
      Object.keys(x).forEach(function (k) { if (k === 'id' || k === 'docs' || k === 'cartelle' || k === 'nome' || x[k] == null || x[k] === '' || typeof x[k] === 'object') return; s.campi[slug(ETICHETTE[k] || k)] = { etichetta: ETICHETTE[k] || k, valore: DATE[k] ? fmtData(x[k]) : String(x[k]) }; });
      (Array.isArray(x.docs) ? x.docs : []).forEach(function (d) { s.documenti.push({ tipo: d.tipo || '', numero: d.numero || '', ente: d.ente || '', emissione: fmtData(d.emissione), scadenza: fmtData(d.scadenza), cartella: d.cartella || '' }); });
      out.push(s);
    });
  };
  mk('dipendente', 'Dipendenti', P.persone); mk('autonomo', 'Lavoratori autonomi', P.autonomi); mk('ditta_esterna', 'Ditte esterne', P.ditte);
  /* documenti dei dipendenti = documenti dell'archivio intestati alla persona */
  var toks = function (n) { return String(n || '').toLowerCase().split(/[^a-zà-ú0-9]+/).filter(Boolean); };
  out.forEach(function (s) {
    if (s.tipo !== 'dipendente') return; var t = toks(s.nome); if (!t.length) return;
    (Array.isArray(A.docs) ? A.docs : []).forEach(function (d) { var x = toks(d.intestatario); if (x.length && t.every(function (w) { return x.indexOf(w) >= 0; })) s.documenti.push({ tipo: d.tipo || d.titolo || '', numero: d.numero || '', ente: d.ente || '', emissione: fmtData(d.emissione), scadenza: fmtData(d.scadenza), cartella: d.categoria || '' }); });
  });
  return out;
}
/* segnaposto disponibili per i modelli: {{dipendente.codice_fiscale}} ecc. */
function segnaposto() {
  var o = {}; soggetti().forEach(function (s) { Object.keys(s.campi).forEach(function (k) { var base = s.tipo + '.' + k; o[base] = s.campi[k].etichetta; }); });
  return o;
}
function righeTabella() {
  var S = soggetti(), cols = {}, ord = [];
  S.forEach(function (s) { Object.keys(s.campi).forEach(function (k) { if (!cols[k]) { cols[k] = s.campi[k].etichetta; ord.push(k); } }); });
  var head = ['Gruppo', 'Nome'].concat(ord.map(function (k) { return cols[k]; }));
  var rows = S.map(function (s) { return [s.gruppo, s.nome].concat(ord.map(function (k) { return s.campi[k] ? s.campi[k].valore : ''; })); });
  return [head].concat(rows);
}
function scarica(blob, nome) { var u = URL.createObjectURL(blob), a = document.createElement('a'); a.href = u; a.download = nome; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(u); }, 30000); }
function oggi() { var d = new Date(), p = function (n) { return (n < 10 ? '0' : '') + n; }; return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()); }
function esportaCsv() {
  var csv = righeTabella().map(function (r) { return r.map(function (v) { return '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"'; }).join(';'); }).join('\r\n');
  scarica(new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' }), 'Dati-aziende-e-persone-' + oggi() + '.csv');
}
function esportaJson() { scarica(new Blob([JSON.stringify({ esportato: new Date().toISOString(), soggetti: soggetti() }, null, 1)], { type: 'application/json' }), 'Dati-aziende-e-persone-' + oggi() + '.json'); }
window.DatiAzienda = { soggetti: soggetti, segnaposto: segnaposto, righe: righeTabella, esportaCsv: esportaCsv, esportaJson: esportaJson };
})();
