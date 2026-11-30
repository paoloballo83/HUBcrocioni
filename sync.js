/* Sincronizzazione tra dispositivi con Firebase (accesso Google + Firestore).
   Sincronizza solo i dati (documenti con scadenze, dati ditta, personale, POS, impostazioni).
   I file allegati (PDF e foto) restano sul dispositivo dove li carichi. */
(function () {
'use strict';
var KEYS = { archivio_ditta_v1: 'archivio', personale_v1: 'personale', pos_v1: 'pos', piattaforma_email: 'email', piattaforma_delpass: 'delpass' };
var FB = 'https://www.gstatic.com/firebasejs/10.12.2/';
var S = { stato: 'spento', utente: '', applicando: false, db: null, auth: null, timer: null, ascolto: false };
var setItem = Storage.prototype.setItem, removeItem = Storage.prototype.removeItem, getItem = Storage.prototype.getItem;
function conf() { return window.HUB_FIREBASE && window.HUB_FIREBASE.projectId ? window.HUB_FIREBASE : null; }
function ls(k) { try { return getItem.call(localStorage, k); } catch (e) { return null; } }
function lsSet(k, v) { try { setItem.call(localStorage, k, v); } catch (e) { } }
function tLoc(k) { return +ls('sync_t_' + k) || 0; }
function dev() { var d = ls('sync_dev'); if (!d) { d = Math.random().toString(36).slice(2, 10); lsSet('sync_dev', d); } return d; }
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
function docRef(n) { return S.db.collection('azienda').doc(n); }

function invia() {
  if (S.stato !== 'attivo' || !S.db) return Promise.resolve();
  var p = Object.keys(KEYS).map(function (k) {
    var v = ls(k), t = tLoc(k); if (v === null) v = '';
    return docRef(KEYS[k]).set({ v: v, t: t || Date.now(), by: dev() });
  });
  return Promise.all(p).then(function () { lsSet('sync_ultimo', String(Date.now())); mostra('ok'); }, function () { mostra('errore'); });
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
  Object.keys(KEYS).forEach(function (k) {
    docRef(KEYS[k]).onSnapshot(function (s) {
      if (!s.exists || s.metadata.hasPendingWrites) return; var d = s.data();
      if (d.by === dev() && d.t <= tLoc(k)) return;
      if (d.t > tLoc(k) && d.v !== (ls(k) || '')) { applica(k, d.v, d.t); mostra('ok'); ricarica(); }
    });
  });
}
function primoAllineamento() {
  return Promise.all(Object.keys(KEYS).map(function (k) { return docRef(KEYS[k]).get().then(function (s) { return { k: k, d: s.exists ? s.data() : null }; }); })).then(function (r) {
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
    var fine = function () { return (daInviare ? invia() : Promise.resolve()).then(function () { ascolta(); if (daApplicare.length) ricarica(); }); };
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
    S.utente = u.email || ''; S.stato = 'attivo'; lsSet('sync_on', '1'); mostra('collego');
    return primoAllineamento().then(function () { mostra('ok'); });
  }).catch(function (e) { S.stato = 'spento'; mostra('errore', (e && e.code === 'permission-denied') || /permission/i.test(String(e && e.message)) ? 'Questo account non è autorizzato: aggiungi la sua e-mail nelle regole di Firestore.' : 'Impossibile collegarsi: controlla la connessione.'); });
}
function esci() { if (S.auth) S.auth.signOut(); lsSet('sync_on', '0'); S.stato = 'spento'; S.ascolto = false; mostra('spento'); }

/* riquadro di stato */
function mostra(tipo, msg) {
  var el = document.getElementById('syncbox'); if (!el) return;
  if (!conf()) { el.innerHTML = ''; return; }
  var u = S.utente ? ' · ' + S.utente.replace(/</g, '') : '', ult = +ls('sync_ultimo') || 0;
  var riga = { spento: 'Non attiva', collego: 'Mi collego…', invio: 'Salvo online…', ok: 'Attiva' + u + (ult ? ' · salvato alle ' + new Date(ult).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' }) : ''), errore: msg || 'Errore di sincronizzazione' }[tipo] || '';
  var colore = tipo === 'errore' ? '#ff8f8f' : tipo === 'ok' ? '#5fd49a' : '#aab6dd';
  el.innerHTML = '<div class="box" style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:14px"><div style="flex:1;min-width:180px"><b>Sincronizzazione</b><div class="small" style="color:' + colore + '">' + riga + '</div></div>' +
    (S.stato === 'attivo' ? '<button class="btn sm sec2" id="sy-ora">Sincronizza ora</button><button class="btn sm sec2" id="sy-esci">Esci</button>' : '<button class="btn sm" id="sy-entra">Accedi con Google</button>') + '</div>';
  var b = document.getElementById('sy-entra'); if (b) b.onclick = function () { avvia(true); };
  b = document.getElementById('sy-ora'); if (b) b.onclick = function () { invia(); };
  b = document.getElementById('sy-esci'); if (b) b.onclick = esci;
}
window.HubSync = { mostra: function () { mostra(S.stato === 'attivo' ? 'ok' : 'spento'); }, avvia: avvia };
document.addEventListener('DOMContentLoaded', function () { mostra(on() ? 'collego' : 'spento'); });
window.addEventListener('load', function () { if (conf() && on()) avvia(false); else mostra('spento'); });
})();
