/* Avviso scadenze per e-mail. Gira ogni mattina su GitHub Actions.
   Legge i dati dell'archivio da Firestore (collezione "azienda"), cerca documenti e scadenze manuali
   scaduti o in scadenza e, se ce ne sono, manda una e-mail riepilogativa.
   Uso:  node alert.js            invio normale (solo nei giorni "chiave")
         node alert.js --forza    invia sempre, anche se oggi non è un giorno chiave
         node alert.js --prova    non invia, stampa il messaggio
         node alert.js --file dati.json   usa un file locale invece di Firestore (per prove) */
'use strict';
var fs = require('fs');
var args = process.argv.slice(2), has = function (a) { return args.indexOf(a) >= 0; };

function oggiRoma() { var p = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Rome', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date()).split('-'); return new Date(Date.UTC(+p[0], +p[1] - 1, +p[2])); }
function parse(s) { if (!s || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return null; var p = s.split('-'); return new Date(Date.UTC(+p[0], +p[1] - 1, +p[2])); }
function giorni(s, oggi) { var d = parse(s); return d ? Math.round((d - oggi) / 86400000) : null; }
function fmt(s) { var p = s.split('-'); return p[2] + '/' + p[1] + '/' + p[0]; }
function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
function quando(g) { if (g < 0) return 'scaduto da ' + (-g) + (g === -1 ? ' giorno' : ' giorni'); if (g === 0) return 'scade OGGI'; return 'scade tra ' + g + (g === 1 ? ' giorno' : ' giorni'); }

/* calcola l'elenco e dice se oggi conviene scrivere */
function analizza(archivio, oggi, personale, scad) {
  var avviso = archivio && archivio.settings && +archivio.settings.avviso > 0 ? +archivio.settings.avviso : 30;
  var docs = Array.isArray(archivio && archivio.docs) ? archivio.docs : [];
  var voci = [];
  docs.forEach(function (d) {
    var g = giorni(d.scadenza, oggi); if (g === null || g > avviso) return;
    var nome = d.manuale ? d.titolo : (d.tipo || d.titolo || 'Documento');
    voci.push({ t: nome + (d.intestatario ? ' - ' + d.intestatario : ''), cat: d.manuale ? 'Scadenza manuale' : (d.categoria || ''), d: d.scadenza, g: g });
  });
  /* documenti di lavoratori autonomi e ditte esterne */
  [['autonomi', 'Autonomo'], ['ditte', 'Ditta esterna']].forEach(function (k) {
    (Array.isArray(personale && personale[k[0]]) ? personale[k[0]] : []).forEach(function (s) {
      (Array.isArray(s.docs) ? s.docs : []).forEach(function (d) {
        var g = giorni(d.scadenza, oggi); if (g === null || g > avviso) return;
        voci.push({ t: (s.nome || '?') + ' - ' + (d.tipo || 'Documento'), cat: k[1], d: d.scadenza, g: g });
      });
    });
  });
  /* Scadenziario (le mie scadenze): salta quelle fatte o con allarme sospeso; ognuna segue il proprio anticipo */
  var propri = [];
  (Array.isArray(scad && scad.items) ? scad.items : []).forEach(function (x) {
    if (!x || x.fatta || x.sospeso) return; var g = giorni(x.data, oggi); if (g === null) return;
    var ant = (Array.isArray(x.anticipi) && x.anticipi.length ? x.anticipi : [x.anticipo == null ? 7 : x.anticipo]).map(Number).filter(function (n) { return !isNaN(n); });
    if (!ant.length || g > Math.max.apply(null, ant)) return;
    voci.push({ t: x.titolo || 'Scadenza', cat: 'Scadenziario', d: x.data, g: g }); propri.push(ant.indexOf(g) >= 0 || (g < 0 && (-g === 1 || (-g) % 7 === 0)));
  });
  voci.sort(function (a, b) { return a.g - b.g; });
  var chiave = (archivio && archivio.settings && Array.isArray(archivio.settings.giorni) && archivio.settings.giorni.length) ? archivio.settings.giorni.map(Number) : [avviso, 30, 15, 7, 3, 2, 1, 0];
  var giornoChiave = propri.some(Boolean) || voci.some(function (v) { return chiave.indexOf(v.g) >= 0 || (v.g < 0 && (-v.g === 1 || (-v.g) % 7 === 0)); });
  return { voci: voci, avviso: avviso, giornoChiave: giornoChiave };
}
function messaggio(voci, oggi) {
  var sc = voci.filter(function (v) { return v.g < 0; }), ur = voci.filter(function (v) { return v.g >= 0; });
  var riga = function (v) { return '- ' + v.t + ': ' + fmt(v.d) + ' (' + quando(v.g) + ')'; };
  var testo = 'Scadenze Edilizia Crocioni al ' + fmt(oggi.toISOString().slice(0, 10)) + '\n';
  if (sc.length) testo += '\nSCADUTI (' + sc.length + ')\n' + sc.map(riga).join('\n') + '\n';
  if (ur.length) testo += '\nIN SCADENZA (' + ur.length + ')\n' + ur.map(riga).join('\n') + '\n';
  testo += '\nApri la piattaforma: https://paoloballo83.github.io/HUBcrocioni/scadenze.html\n';
  var tr = function (v) { var c = v.g < 0 ? '#c81e1e' : v.g <= 7 ? '#d26e00' : '#14823c'; return '<tr><td style="padding:6px 10px;border-bottom:1px solid #e3e6ef"><b>' + esc(v.t) + '</b><br><span style="color:#6a7288;font-size:12px">' + esc(v.cat) + '</span></td><td style="padding:6px 10px;border-bottom:1px solid #e3e6ef;white-space:nowrap">' + fmt(v.d) + '</td><td style="padding:6px 10px;border-bottom:1px solid #e3e6ef;color:' + c + ';font-weight:bold;white-space:nowrap">' + quando(v.g) + '</td></tr>'; };
  var html = '<div style="font-family:Arial,sans-serif;color:#1b2340"><h2 style="color:#1a2c80;margin:0 0 8px">Scadenze Edilizia Crocioni</h2><p style="margin:0 0 12px;color:#6a7288">' + fmt(oggi.toISOString().slice(0, 10)) + ' - ' + sc.length + ' scadute, ' + ur.length + ' in scadenza</p><table style="border-collapse:collapse;width:100%;max-width:640px">' + voci.map(tr).join('') + '</table><p style="margin-top:16px"><a href="https://paoloballo83.github.io/HUBcrocioni/scadenze.html">Apri la piattaforma</a></p></div>';
  return { testo: testo, html: html, oggetto: 'Scadenze: ' + sc.length + ' scadute, ' + ur.length + ' in scadenza' };
}

async function leggi() {
  if (has('--file')) { var j = JSON.parse(fs.readFileSync(args[args.indexOf('--file') + 1], 'utf8')); return { archivio: j.archivio, personale: j.personale || null, scad: j.scad || null, email: j.email || '' }; }
  var admin = require('firebase-admin'), cred = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT || '{}');
  if (!cred.project_id) throw new Error('Manca il segreto FIREBASE_SERVICE_ACCOUNT');
  admin.initializeApp({ credential: admin.credential.cert(cred) });
  var db = admin.firestore(), a = await db.collection('azienda').doc('archivio').get(), e = await db.collection('azienda').doc('email').get(), pp = await db.collection('azienda').doc('personale').get(), ss = await db.collection('azienda').doc('scadenziario').get();
  var arc = null; try { arc = a.exists && a.data().v ? JSON.parse(a.data().v) : null; } catch (x) { }
  var per = null; try { per = pp.exists && pp.data().v ? JSON.parse(pp.data().v) : null; } catch (x) { }
  var sc = null; try { sc = ss.exists && ss.data().v ? JSON.parse(ss.data().v) : null; } catch (x) { }
  return { archivio: arc, personale: per, scad: sc, email: e.exists ? String(e.data().v || '') : '' };
}
(async function () {
  var oggi = oggiRoma(), dati = await leggi();
  if (!dati.archivio) { console.log('Nessun dato online: apri la piattaforma, accedi con Google e sincronizza.'); return; }
  var r = analizza(dati.archivio, oggi, dati.personale, dati.scad);
  console.log('Scadenze da segnalare:', r.voci.length, '- giorno chiave:', r.giornoChiave);
  if (!r.voci.length) return;
  if (!r.giornoChiave && !has('--forza')) { console.log('Oggi non è un giorno chiave: nessuna e-mail.'); return; }
  var m = messaggio(r.voci, oggi), a = process.env.ALERT_TO || dati.email || process.env.GMAIL_USER || '';
  if (has('--prova')) { console.log('A:', a || '(nessun indirizzo)', '\nOggetto:', m.oggetto, '\n\n' + m.testo); return; }
  if (!a) throw new Error('Nessun indirizzo a cui scrivere: salva l\'e-mail nella pagina Scadenze o imposta ALERT_TO');
  var nm = require('nodemailer'), t = nm.createTransport({ service: 'gmail', auth: { user: process.env.GMAIL_USER, pass: process.env.GMAIL_APP_PASSWORD } });
  await t.sendMail({ from: '"Piattaforma Crocioni" <' + process.env.GMAIL_USER + '>', to: a, subject: m.oggetto, text: m.testo, html: m.html });
  console.log('E-mail inviata a', a);
})().catch(function (e) { console.error('ERRORE:', e.message); process.exit(1); });
