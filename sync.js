/* Sincronizzazione tra dispositivi con Firebase (accesso Google + Firestore).
   Sincronizza tutto: dati (archivio, ditta, personale, POS, impostazioni, e-mail, password, chiave AI)
   e i file allegati (PDF e foto), spezzati in blocchi da ~600 KB dentro Firestore (nessun piano a pagamento). */
(function () {
'use strict';
var KEYS = { archivio_ditta_v1: 'archivio', personale_v1: 'personale', piattaforma_email: 'email', piattaforma_delpass: 'delpass', archivio_ditta_apikey: 'apikey', pos_v1: 'pos', cantieri_v1: 'cantieri', pimus_v1: 'pimus', scadenziario_v1: 'scadenziario', durc_v1: 'durc' };
var FB = 'https://www.gstatic.com/firebasejs/10.12.2/';
var S = { stato: 'spento', utente: '', applicando: false, db: null, auth: null, timer: null, ascolto: false };
var setItem = Storage.prototype.setItem, removeItem = Storage.prototype.removeItem, getItem = Storage.prototype.getItem;
function conf() { return window.HUB_FIREBASE && window.HUB_FIREBASE.projectId ? window.HUB_FIREBASE : null; }
function ls(k) { try { return getItem.call(localStorage, k); } catch (e) { return null; } }
function lsSet(k, v) { try { setItem.call(localStorage, k, v); } catch (e) { } }
function tLoc(k) { return +ls('sync_t_' + k) || 0; }
function dev() { var d = ls('sync_dev'); if (!d) { d = Math.random().toString(36).slice(2, 10); lsSet('sync_dev', d); } return d; }
function chiavi() { return Object.keys(KEYS).filter(function (k) { return !(k === 'pos_v1' && ls('sync_nopos') === '1'); }); }
function on() { return ls('sync_on') === '1'; }

/* ogni scrittura sui dati sincronizzati aggiorna l'orario locale e programma l'invio */
Storage.prototype.setItem = function (k, v) {
  setItem.call(this, k, v);
  if (this === localStorage && KEYS[k] && !S.applicando) { lsSet('sync_t_' + k, String(Date.now())); programma(); }
};
Storage.prototype.removeItem = function (k) {
  removeItem.call(this, k);
  if (this === localStorage && KEYS[k] && !S.applicando) { lsSet('sync_t_' + k, String(Date.now())); programma(); }
};
function programma() { if (S.stato !== 'attivo') return; clearTimeout(S.timer); S.timer = setTimeout(invia, 1500); mostra('invio'); }

function carica(src) { return new Promise(function (ok, ko) { var s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = function () { ko(new Error('rete')); }; document.head.appendChild(s); }); }
function sdk() {
  if (window.firebase && firebase.firestore && firebase.auth) return Promise.resolve();
  return carica(FB + 'firebase-app-compat.js').then(function () { return Promise.all([carica(FB + 'firebase-auth-compat.js'), carica(FB + 'firebase-firestore-compat.js')]); });
}

/* ---- file allegati (IndexedDB <-> Firestore a blocchi) ---- */
var BLK = 600000;
function idb() { return new Promise(function (ok, ko) { var r = indexedDB.open('archivio_ditta', 2); r.onupgradeneeded = function () { var n = r.result.objectStoreNames; if (!n.contains('files')) r.result.createObjectStore('files'); if (!n.contains('meta')) r.result.createObjectStore('meta'); }; r.onsuccess = function () { ok(r.result); }; r.onerror = function () { ko(r.error); }; }); }
function fget(id) { return idb().then(function (d) { return new Promise(function (ok, ko) { var q = d.transaction('files', 'readonly').objectStore('files').get(id); q.onsuccess = function () { ok(q.result || null); }; q.onerror = function () { ko(q.error); }; }); }); }
function fput(id, b) { return idb().then(function (d) { return new Promise(function (ok, ko) { var t = d.transaction('files', 'readwrite'); t.objectStore('files').put(b, id); t.oncomplete = function () { ok(); }; t.onerror = function () { ko(t.error); }; }); }); }
function b64(blob) { return new Promise(function (ok, ko) { var r = new FileReader(); r.onload = function () { ok(String(r.result).split(',')[1] || ''); }; r.onerror = function () { ko(r.error); }; r.readAsDataURL(blob); }); }
function daB64(s) { var bin = atob(s), u = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u; }
function leggiDocs() { try { var a = JSON.parse(ls('archivio_ditta_v1') || 'null'); return a && Array.isArray(a.docs) ? a.docs : []; } catch (e) { return []; } }
function leggiEst() { try { var p = JSON.parse(ls('personale_v1') || 'null') || {}, o = []; ['autonomi', 'ditte'].forEach(function (k) { (Array.isArray(p[k]) ? p[k] : []).forEach(function (x) { (Array.isArray(x.docs) ? x.docs : []).forEach(function (d) { o.push(d); }); }); }); return o; } catch (e) { return []; } }
function cancellaRemoto(id, n) { var p = []; for (var i = 0; i < n; i++) p.push(S.db.collection('azienda_filedata').doc(id + '__' + i).delete()); return Promise.all(p).then(function () { return S.db.collection('azienda_filemeta').doc(id).delete(); }); }
function su(d, blob) {
  var n = Math.max(1, Math.ceil(blob.size / BLK)), seq = Promise.resolve();
  for (var i = 0; i < n; i++) (function (i) { seq = seq.then(function () { return b64(blob.slice(i * BLK, (i + 1) * BLK)); }).then(function (x) { return S.db.collection('azienda_filedata').doc(d.id + '__' + i).set({ b: x, id: d.id, n: i }); }); })(i);
  return seq.then(function () { return S.db.collection('azienda_filemeta').doc(d.id).set({ n: n, size: d.file.size, name: d.file.name || '', type: d.file.type || 'application/octet-stream', t: Date.now(), by: dev() }); });
}
function giu(d, m) {
  var parti = [], seq = Promise.resolve();
  for (var i = 0; i < m.n; i++) (function (i) { seq = seq.then(function () { return S.db.collection('azienda_filedata').doc(d.id + '__' + i).get(); }).then(function (s) { if (!s.exists) throw new Error('blocco mancante'); parti.push(daB64(s.data().b)); }); })(i);
  return seq.then(function () { return fput(d.id, new Blob(parti, { type: m.type || 'application/octet-stream' })); });
}
function sincFile() {
  if (S.stato !== 'attivo' || !S.db) return Promise.resolve();
  if (S.fileBusy) { S.fileAncora = true; return Promise.resolve(); }
  S.fileBusy = true;
  var docs = leggiDocs().concat(leggiEst()).filter(function (d) { return d.file && d.id; }), tutti = leggiDocs().concat(leggiEst()), seq = Promise.resolve(), fatti = 0;
  docs.forEach(function (d) {
    seq = seq.then(function () {
      return Promise.all([S.db.collection('azienda_filemeta').doc(d.id).get(), fget(d.id)]).then(function (r) {
        var m = r[0].exists ? r[0].data() : null, loc = r[1], locOk = !!loc, remOk = !!m && !!loc ? m.size === loc.size : !!m;
        if (locOk && !remOk) { mostra('file', 'Carico i file online… ' + d.file.name); return (m ? cancellaRemoto(d.id, m.n) : Promise.resolve()).then(function () { d.file.size = loc.size; return su({ id: d.id, file: { size: loc.size, name: d.file.name, type: d.file.type } }, loc); }).then(function () { fatti++; }); }
        if (!locOk && remOk) { mostra('file', 'Scarico i file… ' + d.file.name); return giu(d, m).then(function () { fatti++; }); }
      });
    }).catch(function (e) { S.fileErr = true; (S.fileKo = S.fileKo || []).push(d.file.name || d.id); });
  });
  /* pulizia: file online di documenti che non esistono più */
  if (tutti.length) seq = seq.then(function () { return S.db.collection('azienda_filemeta').get(); }).then(function (q) {
    var ids = {}; tutti.forEach(function (d) { ids[d.id] = 1; }); var p = [];
    q.forEach(function (s) { if (!ids[s.id] && Date.now() - (s.data().t || 0) > 30 * 86400000) p.push(cancellaRemoto(s.id, s.data().n || 1)); }); return Promise.all(p);
  }).catch(function () { });
  return seq.then(function () { S.fileBusy = false; mostra(S.fileErr ? 'errore' : 'ok', S.fileErr ? 'File non sincronizzati: ' + (S.fileKo || []).slice(0, 3).join(', ') + '. Se sono solo sul computer, aprilo e premi Sincronizza ora.' : ''); S.fileErr = false; S.fileKo = []; if (S.fileAncora) { S.fileAncora = false; return sincFile(); } });
}
function docRef(n) { return S.db.collection('azienda').doc(n); }
function senzaPos(k) { return function (e) { if (k === 'pos_v1' && e && e.code === 'permission-denied') { lsSet('sync_nopos', '1'); S.posNegato = 1; return null; } throw e; }; }

function invia() {
  if (S.stato !== 'attivo' || !S.db) return Promise.resolve();
  var p = chiavi().map(function (k) {
    var v = ls(k), t = tLoc(k); if (v === null) v = '';
    return docRef(KEYS[k]).set({ v: v, t: t || Date.now(), by: dev() }).catch(senzaPos(k));
  });
  return Promise.all(p).then(function () { lsSet('sync_ultimo', String(Date.now())); mostra('ok'); return sincFile(); }, function () { mostra('errore'); });
}
/* Allineamento completo (ogni ora): confronta ogni dato con quello online, scarica il più recente o carica il proprio, poi sincronizza i file. */
function allinea() {
  if (S.stato !== 'attivo' || !S.db || S.allineando) return Promise.resolve();
  S.allineando = true; var scarico = false;
  return Promise.all(chiavi().map(function (k) {
    return docRef(KEYS[k]).get({ source: 'server' }).then(function (s) {
      var tl = tLoc(k), v = ls(k) || '';
      if (s.exists) {
        var d = s.data();
        if (d.t > tl && d.v !== v) { applica(k, d.v, d.t); scarico = true; return; }
        if (d.v === v) return;
      }
      if (v !== '' || s.exists) return docRef(KEYS[k]).set({ v: v, t: tl || Date.now(), by: dev() });
    }).catch(senzaPos(k));
  })).then(function () { lsSet('sync_ultimo', String(Date.now())); mostra('ok'); return sincFile(); })
    .then(function () { S.allineando = false; if (scarico) ricarica(); }, function () { S.allineando = false; mostra('errore'); });
}
function applica(k, v, t) {
  S.applicando = true;
  try { if (v === '' || v == null) removeItem.call(localStorage, k); else setItem.call(localStorage, k, v); lsSet('sync_t_' + k, String(t)); } finally { S.applicando = false; }
}
function ricarica() {
  var m = document.getElementById('modal'), inModale = m && !m.hidden, ultimo = +sessionStorage.getItem('sync_reload') || 0;
  var ae = document.activeElement; if (inModale || (ae && /INPUT|TEXTAREA|SELECT/.test(ae.tagName)) || Date.now() - ultimo < 8000) return;
  try { sessionStorage.setItem('sync_reload', String(Date.now())); } catch (e) { }
  location.reload();
}
function ascolta() {
  if (S.ascolto) return; S.ascolto = true;
  chiavi().forEach(function (k) {
    docRef(KEYS[k]).onSnapshot(function (s) {
      if (!s.exists || s.metadata.hasPendingWrites) return; var d = s.data();
      if (d.by === dev() && d.t <= tLoc(k)) return;
      if (d.t > tLoc(k) && d.v !== (ls(k) || '')) { applica(k, d.v, d.t); mostra('ok'); ricarica(); }
    }, function (e) { try { senzaPos(k)(e); } catch (x) { } });
  });
}
function primoAllineamento() {
  return Promise.all(chiavi().map(function (k) { return docRef(KEYS[k]).get().then(function (s) { return { k: k, d: s.exists ? s.data() : null }; }).catch(senzaPos(k)); })).then(function (r) {
    r = r.filter(Boolean);
    var conflitto = [], daApplicare = [], daInviare = false;
    r.forEach(function (x) {
      var k = x.k, loc = ls(k) || '', t = tLoc(k), d = x.d;
      if (!d || d.v === undefined || (d.v === '' && !d.t)) { if (loc) daInviare = true; return; }
      if (d.v === loc) { lsSet('sync_t_' + x.k, String(d.t)); return; }
      if (!loc) { daApplicare.push(x); return; }
      if (t && t > d.t) { daInviare = true; return; }
      if (t && d.t > t) { daApplicare.push(x); return; }
      conflitto.push(x);
    });
    daApplicare.forEach(function (x) { applica(x.k, x.d.v, x.d.t); });
    var fine = function () { return (daInviare ? invia() : Promise.resolve()).then(function () { ascolta(); presenza(); sincFile(); if (daApplicare.length) ricarica(); }); };
    if (!conflitto.length) return fine();
    return new Promise(function (ok) {
      var m = document.getElementById('modal'); var box = document.createElement('div');
      box.style.cssText = 'position:fixed;inset:0;z-index:999;background:rgba(5,10,25,.82);display:flex;align-items:center;justify-content:center;padding:16px';
      box.innerHTML = '<div style="background:#131e3f;border:1px solid #2a3a6a;border-radius:14px;padding:20px;max-width:420px;color:#eef2ff;font-family:inherit"><h2 style="margin:0 0 8px">Dati diversi trovati</h2><p style="color:#aab6dd;font-size:15px">Questo dispositivo e l\'archivio online hanno dati diversi. Quale vuoi tenere? L\'altra versione viene salvata come copia di sicurezza su questo dispositivo.</p><div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:14px"><button id="sy-on" style="flex:1;padding:12px;border:0;border-radius:10px;background:#4766f0;color:#fff;font-weight:600">Usa i dati online</button><button id="sy-loc" style="flex:1;padding:12px;border:1px solid #2a3a6a;border-radius:10px;background:#1b2a55;color:#fff;font-weight:600">Usa questo dispositivo</button></div></div>';
      document.body.appendChild(box);
      var chiudi = function () { box.remove(); ok(); };
      document.getElementById('sy-on').onclick = function () { conflitto.forEach(function (x) { lsSet('sync_prebackup_' + x.k, ls(x.k) || ''); applica(x.k, x.d.v, x.d.t); }); daApplicare = daApplicare.concat(conflitto); chiudi(); };
      document.getElementById('sy-loc').onclick = function () { conflitto.forEach(function (x) { lsSet('sync_prebackup_remoto_' + x.k, x.d.v); lsSet('sync_t_' + x.k, String(Date.now())); }); daInviare = true; chiudi(); };
    }).then(fine);
  });
}
function avvia(accesso) {
  var c = conf(); if (!c) return Promise.resolve();
  mostra('collego');
  return sdk().then(function () {
    if (!firebase.apps.length) firebase.initializeApp(c);
    S.auth = firebase.auth(); S.db = firebase.firestore();
    return new Promise(function (ok) {
      var gia = false, off = S.auth.onAuthStateChanged(function (u) {
        if (gia) return; gia = true; off();
        if (u) return ok(u);
        if (!accesso) return ok(null);
        var pr = new firebase.auth.GoogleAuthProvider();
        S.auth.signInWithPopup(pr).then(function (r) { ok(r.user); }, function (e) { mostra('errore', e && e.code === 'auth/popup-blocked' ? 'Il browser ha bloccato la finestra di accesso: consentila e riprova.' : 'Accesso non riuscito.'); ok(null); });
      });
    });
  }).then(function (u) {
    if (!u) { S.stato = 'spento'; lsSet('sync_on', '0'); mostra('spento'); return; }
    var prevU = ls('sync_user'); S.utente = u.email || ''; lsSet('sync_user', S.utente); if (prevU !== S.utente && /(index\.html|\/)$/.test(location.pathname)) setTimeout(function () { location.reload(); }, 400); S.stato = 'attivo'; lsSet('sync_on', '1'); mostra('collego');
    return primoAllineamento().then(function () { mostra('ok'); });
  }).catch(function (e) { S.stato = 'spento'; mostra('errore', (e && e.code === 'permission-denied') || /permission/i.test(String(e && e.message)) ? 'Questo account non è autorizzato: aggiungi la sua e-mail nelle regole di Firestore.' : 'Impossibile collegarsi: controlla la connessione.'); });
}

/* Gestione accessi (solo amministratore): chi può entrare e chi vede anche il POS */
function invita(email, via) {
  var h = new Date().getHours(), saluto = h < 13 ? 'Buongiorno' : h < 18 ? 'Buon pomeriggio' : 'Buonasera', link = 'https://paoloballo83.github.io/HUBcrocioni/';
  var testo = saluto + ',\nti ho dato accesso alla Piattaforma Crocioni.\n\n1) Apri questo link: ' + link + '\n2) Tocca "Accedi con Google" e usa questo account: ' + email + '\n3) Sul telefono: dal menu del browser scegli "Aggiungi a schermata Home".\n\nAttenzione: nel link maiuscole e minuscole contano. Se hai problemi chiamami.\nPaolo';
  var url = via === 'mail' ? 'mailto:' + encodeURIComponent(email) + '?subject=' + encodeURIComponent('Accesso alla Piattaforma Crocioni') + '&body=' + encodeURIComponent(testo) : 'https://wa.me/?text=' + encodeURIComponent(testo);
  window.open(url, via === 'mail' ? '_self' : '_blank');
}
function gestisciAccessi() {
  var ref = S.db.collection('accessi').doc('lista'), dati = { emails: [], emails_pos: [] };
  var o = document.createElement('div'); o.style.cssText = 'position:fixed;inset:0;z-index:9999;background:rgba(5,10,30,.92);display:flex;align-items:center;justify-content:center;padding:14px';
  document.body.appendChild(o);
  function disegna(msg) {
    o.innerHTML = '<div style="background:#111c3d;border:1px solid #3a4a80;border-radius:14px;padding:18px;max-width:520px;width:100%;max-height:90vh;overflow:auto;color:#fff"><h2 style="margin:0 0 6px">Chi può entrare</h2><p class="small" style="color:#aab6dd;margin:0 0 12px">Aggiungi l\'e-mail Google di chi deve vedere i dati. Basta che acceda con quell\'account. Spunta «POS» solo per chi deve vedere anche i POS.</p>' +
      (msg ? '<p style="color:#ffb3b3">' + msg + '</p>' : '') +
      dati.emails.map(function (m, i) { return '<div style="display:flex;gap:8px;align-items:center;padding:8px 0 2px"><span style="flex:1;word-break:break-all">' + m.replace(/</g, '&lt;') + '</span><label style="display:flex;gap:5px;align-items:center;font-size:13px"><input type="checkbox" data-pos="' + i + '"' + (dati.emails_pos.indexOf(m) >= 0 ? ' checked' : '') + '> POS</label><button class="btn sm sec2" data-del="' + i + '">Togli</button></div><div style="display:flex;gap:8px;padding:6px 0 8px;border-bottom:1px solid #2a3866"><span class="small" style="color:#aab6dd;flex:1;align-self:center">Invita:</span><button class="btn sm" data-inv="mail" data-i="' + i + '">Mail</button><button class="btn sm" data-inv="wa" data-i="' + i + '">WhatsApp</button></div>'; }).join('') +
      (dati.emails.length ? '' : '<p class="small" style="color:#aab6dd">Nessuno aggiunto.</p>') +
      '<div style="display:flex;gap:8px;margin-top:14px"><input id="ac-m" type="email" placeholder="email@gmail.com" style="flex:1"><button class="btn" id="ac-add">Aggiungi</button></div><div style="text-align:right;margin-top:14px"><button class="btn sec2" id="ac-x">Chiudi</button></div></div>';
    o.querySelector('#ac-x').onclick = function () { o.remove(); };
    o.querySelector('#ac-add').onclick = function () { var v = o.querySelector('#ac-m').value.trim().toLowerCase(); if (!/^\S+@\S+\.\S+$/.test(v)) return disegna('Scrivi un\'e-mail valida.'); if (dati.emails.indexOf(v) < 0) dati.emails.push(v); salva(); };
    Array.prototype.forEach.call(o.querySelectorAll('[data-inv]'), function (b) { b.onclick = function () { invita(dati.emails[+b.dataset.i], b.dataset.inv); }; });
    Array.prototype.forEach.call(o.querySelectorAll('[data-del]'), function (b) { b.onclick = function () { var m = dati.emails[+b.dataset.del]; dati.emails.splice(+b.dataset.del, 1); dati.emails_pos = dati.emails_pos.filter(function (x) { return x !== m; }); salva(); }; });
    Array.prototype.forEach.call(o.querySelectorAll('[data-pos]'), function (b) { b.onchange = function () { var m = dati.emails[+b.dataset.pos], i = dati.emails_pos.indexOf(m); if (b.checked && i < 0) dati.emails_pos.push(m); if (!b.checked && i >= 0) dati.emails_pos.splice(i, 1); salva(); }; });
  }
  function salva() { ref.set({ emails: dati.emails, emails_pos: dati.emails_pos }).then(function () { disegna('Salvato.'); }, function (e) { disegna(e && e.code === 'permission-denied' ? 'Non hai il permesso: solo l\'amministratore può cambiare l\'elenco (e le Regole di Firebase vanno aggiornate).' : 'Errore: ' + (e && e.message)); }); }
  ref.get().then(function (s) { if (s.exists) { var d = s.data(); dati.emails = d.emails || []; dati.emails_pos = d.emails_pos || []; } disegna(''); }, function () { disegna('Non riesco a leggere l\'elenco (Regole di Firebase da aggiornare?).'); });
}
function esci() { if (S.auth) S.auth.signOut(); lsSet('sync_on', '0'); S.stato = 'spento'; S.ascolto = false; mostra('spento'); }


/* spazio occupato */
function mb(n) { return n >= 1e9 ? (n / 1e9).toFixed(2) + ' GB' : (n / 1e6).toFixed(n < 1e7 ? 1 : 0) + ' MB'; }
function spazio() {
  var d = leggiDocs().concat(leggiEst()).filter(function (x) { return x.file && x.file.size; }), tot = 0;
  d.forEach(function (x) { tot += +x.file.size || 0; });
  var online = Math.round(tot * 1.34), perc = Math.min(100, Math.round(online / 1073741824 * 100));
  var t = d.length + ' file · ' + mb(tot) + ' · online ~' + mb(online) + ' su 1 GB (' + perc + '%)';
  if (S.dispositivo) t += ' · su questo dispositivo ' + mb(S.dispositivo);
  return t;
}
try { if (navigator.storage && navigator.storage.estimate) navigator.storage.estimate().then(function (e) { S.dispositivo = e.usage || 0; mostra(S.stato === 'attivo' ? 'ok' : 'spento'); }); } catch (e) { }

/* riquadro di stato */
/* chi è collegato adesso: ogni dispositivo scrive un "battito" ogni minuto in azienda/presenza */
function presenza() {
  if (S.pres || !S.db) return; S.pres = true;
  var ref = docRef('presenza');
  function chiave() { return (S.utente || '').replace(/[.#$\[\]\/]/g, '_'); }
  function batti() { if (S.stato !== 'attivo' || document.hidden || !S.utente) return; var o = {}; o[chiave()] = { t: Date.now(), email: S.utente }; ref.set(o, { merge: true }).catch(function () { }); }
  batti(); setInterval(batti, 60000); document.addEventListener('visibilitychange', batti);
  ref.onSnapshot(function (sn) {
    var d = sn.exists ? sn.data() : {}, ora = Date.now();
    S.online = Object.keys(d).map(function (k) { return d[k]; }).filter(function (x) { return x && x.email && ora - x.t < 150000; }).map(function (x) { return x.email; });
    mostra(S.ultTipo || 'ok');
  }, function () { });
  setInterval(function () { if (S.online) mostra(S.ultTipo || 'ok'); }, 60000);
}
function mostra(tipo, msg) {
  S.ultTipo = tipo;
  var el = document.getElementById('syncbox'); if (!el) return;
  if (!conf()) { el.innerHTML = ''; return; }
  var u = S.utente ? ' · ' + S.utente.replace(/</g, '') : '', ult = +ls('sync_ultimo') || 0;
  var riga = { spento: 'Non attiva', collego: 'Mi collego…', invio: 'Salvo online…', ok: 'Attiva' + u + (ult ? ' · salvato alle ' + new Date(ult).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' }) : ''), file: msg || 'Sincronizzo i file…', errore: msg || 'Errore di sincronizzazione' }[tipo] || '';
  var colore = tipo === 'errore' ? '#ff8f8f' : tipo === 'ok' ? '#5fd49a' : '#aab6dd';
  el.innerHTML = '<div class="box" style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:14px"><div style="flex:1;min-width:180px"><b>Sincronizzazione</b><div class="small" style="color:' + colore + '">' + riga + '</div><div class="small" style="color:#aab6dd;margin-top:2px">' + spazio() + '</div>' + (S.stato === 'attivo' && S.online ? '<div class="small" style="color:#7be8a4;margin-top:4px">● Collegati ora: ' + (S.online.length ? S.online.map(function (e) { return e.replace(/</g, '').replace(/@.*/, ''); }).join(', ') : 'nessuno') + '</div>' : '') + '</div>' +
    (S.stato === 'attivo' ? '<button class="btn sm sec2" id="sy-ora">Sincronizza ora</button><button class="btn sm sec2" id="sy-acc">Chi può entrare</button><button class="btn sm sec2" id="sy-esci">Esci</button>' : '<button class="btn sm" id="sy-entra">Accedi con Google</button>') + '<label style="flex-basis:100%;display:flex;gap:8px;align-items:center;font-size:13px;color:#aab6dd;margin:0"><input type="checkbox" id="sy-nopos" style="width:18px;height:18px;margin:0"' + (ls('sync_nopos') === '1' ? ' checked' : '') + '> Su questo dispositivo nascondi il POS e non sincronizzarlo</label></div>';
  var b = document.getElementById('sy-entra'); if (b) b.onclick = function () { avvia(true); };
  b = document.getElementById('sy-nopos'); if (b) b.onchange = function () { lsSet('sync_nopos', b.checked ? '1' : '0'); location.reload(); };
  b = document.getElementById('sy-acc'); if (b) b.onclick = gestisciAccessi;
  b = document.getElementById('sy-ora'); if (b) b.onclick = function () { allinea(); };
  b = document.getElementById('sy-esci'); if (b) b.onclick = esci;
}
setInterval(function () { if (S.stato === 'attivo' && !document.hidden) sincFile(); }, 300000);
setInterval(allinea, 3600000); // ogni ora, anche con la finestra in secondo piano
window.addEventListener('online', function () { setTimeout(allinea, 3000); });
document.addEventListener('visibilitychange', function () { if (!document.hidden) sincFile(); });
function prendi(id) {
  return fget(id).then(function (b) {
    if (b || S.stato !== 'attivo' || !S.db) return b;
    return S.db.collection('azienda_filemeta').doc(id).get().then(function (s) { if (!s.exists) return null; return giu({ id: id }, s.data()).then(function () { return fget(id); }); }).catch(function () { return null; });
  });
}
window.HubSync = { utente: function () { return S.utente || ls('sync_user') || ''; }, prendi: prendi, files: sincFile, allinea: allinea, mostra: function () { mostra(S.stato === 'attivo' ? 'ok' : 'spento'); }, avvia: avvia };
document.addEventListener('DOMContentLoaded', function () { mostra(on() ? 'collego' : 'spento'); });
window.addEventListener('load', function () { if (conf() && on()) avvia(false); else mostra('spento'); });
})();

/* aggiornamento automatico dell'app: quando c'è una versione nuova la ricarica da sola (anche l'app installata sul PC) */
(function () {
  if (!('serviceWorker' in navigator) || location.protocol.indexOf('http') !== 0) return;
  var aveva = !!navigator.serviceWorker.controller, inAttesa = false;
  function occupato() { var m = document.getElementById('modal'), ae = document.activeElement; return (m && !m.hidden) || (ae && /INPUT|TEXTAREA|SELECT/.test(ae.tagName)); }
  function ricarica() {
    var u = +sessionStorage.getItem('sw_reload') || 0; if (Date.now() - u < 20000) return;
    if (occupato()) { if (!inAttesa) { inAttesa = true; var t = setInterval(function () { if (!occupato()) { clearInterval(t); inAttesa = false; ricarica(); } }, 4000); } return; }
    try { sessionStorage.setItem('sw_reload', String(Date.now())); } catch (e) { }
    location.reload();
  }
  navigator.serviceWorker.addEventListener('controllerchange', function () { if (!aveva) { aveva = true; return; } ricarica(); });
  function controlla() { navigator.serviceWorker.getRegistration().then(function (r) { if (r) r.update(); }).catch(function () { }); }
  document.addEventListener('visibilitychange', function () { if (!document.hidden) controlla(); });
  setInterval(controlla, 15 * 60 * 1000);
  window.addEventListener('focus', controlla);
})();
