/* Elenco dei moduli della piattaforma.
   Per aggiungere un programma: carica il suo file .html e aggiungi una riga qui sotto.
   Un modulo che vuole mostrare avvisi in home salva in localStorage la chiave
   'piattaforma_alert_<id>' = {items:[{t:'testo', s:'scaduto'|'urgente', g:'tra 12 giorni', d:'AAAA-MM-GG'}]} */
window.MODULI = [
  { id: 'pos', col: '#ff8a1a', nome: 'POS cantiere', desc: 'Redigi il Piano Operativo di Sicurezza partendo dal PSC', url: 'pos.html', cls: 'pos-mod',
    icon: '<path d="M12 3l8 3v5c0 5-3.4 8.4-8 10-4.600-1.600-8-5-8-10V6z"/><path d="M8.500 12l2.500 2.500 4.500-5"/>' },
  { id: 'archivio', col: '#4d8dff', nome: 'Archivio Ditta', desc: 'Attestati, SOA, ISO, White List e scadenze', url: 'archivio.html',
    icon: '<path d="M14 3H7a2 2 0 00-2 2v14a2 2 0 002 2h10a2 2 0 002-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h6"/>' },
  { id: 'scadenziario', col: '#ff5a6e', nome: 'Scadenziario', desc: 'Mie scadenze, scadenze ditta e ditte esterne', url: 'scadenziario.html',
    icon: '<circle cx="12" cy="13" r="7.5"/><path d="M12 9v4.500l3 1.500M9 3h6M5 5l2 2M19 5l-2 2"/>' },
  { id: 'durc', col: '#b07cff', nome: 'Contatore DURC di congruità', desc: 'Importo lavori, % manodopera e giornate lavorate', url: 'durc.html',
    icon: '<path d="M4 20V10M10 20V4M16 20v-8M22 20H2"/><path d="M13 7l3-3 3 3"/>' },
  { id: 'cantieri', col: '#f5c518', nome: 'Cantieri', desc: 'CUP, CIG, CNCE, committente, importi e figure', url: 'cantieri.html',
    icon: '<path d="M3 21h18M5 21V9l7-5 7 5v12"/><path d="M9 21v-6h6v6M9 11h.01M15 11h.01"/>' },
  { id: 'pimus', col: '#ff8a3d', nome: 'PiMUS', desc: 'Dati committente, cantiere, squadra e attestati', url: 'pimus.html',
    icon: '<path d="M4 21V3M20 21V3M4 8h16M4 14h16"/><path d="M9 3v18M15 3v18"/>' },
  { id: 'scadenze', nome: 'Scadenze', desc: 'Elenco di tutte le scadenze, invio e-mail', url: 'scadenze.html', sotto: 'scadenziario',
    icon: '<rect x="3.5" y="5" width="17" height="15" rx="2"/><path d="M8 3v4M16 3v4M3.5 10h17M8 14h3M13 14h3M8 17h3"/>' },
  { id: 'personale', col: '#2ecc8f', nome: 'Personale', desc: 'Schede operai e attestati', url: 'personale.html',
    icon: '<circle cx="9" cy="8" r="3.2"/><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6M16 5.5a3 3 0 010 5.7M18 14.5c1.7.7 3 2.5 3 5.5"/>' },
  { id: 'esterni', nome: 'Scadenziario · ditte esterne', desc: 'Documenti di autonomi e ditte esterne', url: 'personale.html?v=esterni', sotto: 'scadenziario',
    icon: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M9 7V5a2 2 0 012-2h2a2 2 0 012 2v2M3 13h18"/>' },
  { id: 'whatsapp', nome: 'WhatsApp Web', desc: 'Apri WhatsApp e allega i documenti', url: 'https://web.whatsapp.com/', blank: 1, solo: 'paoloballo83@gmail.com', cls: 'wa-mod',
    icon: '<path d="M4 20l1.2-4A8 8 0 1 1 8.200 18.800z"/><path d="M9 9.500c0 3 2.500 5.500 5.500 5.500l1-1.500-2-1-.8.800c-1-.4-1.800-1.200-2.200-2.200l.8-.8-1-2z"/>' }
];

/* Scadenziario: calcolo condiviso (pagina Scadenziario + Home) */
window.SCAD = (function () {
  function p2(n) { return (n < 10 ? '0' : '') + n; }
  function iso(d) { return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()); }
  function parse(s) { var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || ''); return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null; }
  function oggi() { var d = new Date(); return new Date(d.getFullYear(), d.getMonth(), d.getDate()); }
  /* ripetizione: 'no' oppure '<n><u>' con u = d (giorni), w (settimane), m (mesi), y (anni). Compatibile con i vecchi valori 7, 1m, 3m, 6m, 1y */
  function rip(r) { if (!r || r === 'no') return null; if (r === '7') return { n: 1, u: 'w' }; var x = /^(\d+)([dwmy])$/.exec(String(r)); return x ? { n: Math.max(1, +x[1]), u: x[2] } : null; }
  var UN = { d: ['giorno', 'giorni'], w: ['settimana', 'settimane'], m: ['mese', 'mesi'], y: ['anno', 'anni'] };
  function ripTxt(r) { var x = rip(r); if (!x) return 'Non si ripete'; return x.n === 1 ? { d: 'Ogni giorno', w: 'Ogni settimana', m: 'Ogni mese', y: 'Ogni anno' }[x.u] : 'Ogni ' + x.n + ' ' + UN[x.u][1]; }
  var RIP = {};
  ['no', '1d', '1w', '2w', '1m', '2m', '3m', '4m', '6m', '1y', '2y', '3y', '5y'].forEach(function (k) { RIP[k] = ripTxt(k); });
  function avanza(s, r) {
    var d = parse(s), x = rip(r); if (!d || !x) return s;
    if (x.u === 'd' || x.u === 'w') { d.setDate(d.getDate() + x.n * (x.u === 'w' ? 7 : 1)); return iso(d); }
    var mesi = x.u === 'y' ? 12 * x.n : x.n, g = d.getDate(); d.setDate(1); d.setMonth(d.getMonth() + mesi);
    var ult = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate(); d.setDate(Math.min(g, ult)); return iso(d);
  }
  function giorni(s) { var d = parse(s); return d ? Math.round((d - oggi()) / 86400000) : null; }
  function txt(g) { return g < 0 ? 'scaduta da ' + (-g) + (g === -1 ? ' giorno' : ' giorni') : g === 0 ? 'scade oggi' : g === 1 ? 'scade domani' : 'tra ' + g + ' giorni'; }
  function antic(x) { var a = Array.isArray(x.anticipi) && x.anticipi.length ? x.anticipi : [x.anticipo == null ? 7 : x.anticipo]; return a.map(Number).filter(function (n) { return !isNaN(n); }).sort(function (p, q) { return q - p; }); }
  function dati() { try { var d = JSON.parse(localStorage.getItem('scadenziario_v1')); return d && Array.isArray(d.items) ? d.items : []; } catch (e) { return []; } }
  function alerts() {
    var o = [];
    dati().forEach(function (x) {
      if (x.fatta || x.sospeso || !x.allarmi || !x.allarmi.home) return; var g = giorni(x.data); if (g == null) return;
      var a = Math.max.apply(null, antic(x)); if (g > a) return;
      o.push({ t: x.titolo || 'Scadenza', s: g < 0 ? 'scaduto' : 'urgente', g: txt(g), d: x.data, n: x.allarmi.notifica ? 1 : 0, u: 'scadenziario.html#s=' + x.id });
    });
    return o;
  }
  return { RIP: RIP, rip: rip, ripTxt: ripTxt, UN: UN, antic: antic, avanza: avanza, giorni: giorni, txt: txt, parse: parse, iso: iso, dati: dati, alerts: alerts };
})();

/* Barra a schede dello Scadenziario (3 sezioni in una cartella unica). a = 'mie' | 'ditta' | 'esterni' */
window.scNav = function (a) {
  var el = document.getElementById('scnav'); if (!el) return;
  var T = [['mie', 'Le mie scadenze', 'scadenziario.html'], ['ditta', 'Scadenze ditta', 'scadenze.html'], ['esterni', 'Ditte esterne', 'personale.html?v=esterni']];
  el.className = 'scnav';
  el.innerHTML = T.map(function (t) { return '<a href="' + t[2] + '"' + (t[0] === a ? ' class="on"' : '') + '>' + t[1] + '</a>'; }).join('');
};

/* Conferma di cancellazione con la stessa password usata nel resto dell'app (Archivio → Altro). Se non c'è password, chiede solo conferma. */
window.confermaPass = function (msg, onYes, label) {
  var hp = ''; try { hp = localStorage.getItem('piattaforma_delpass') || ''; } catch (e) { }
  function hash(s) {
    s = 'crocioni|' + s;
    if (window.crypto && crypto.subtle && window.TextEncoder) return crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)).then(function (b) { return Array.prototype.map.call(new Uint8Array(b), function (x) { return ('0' + x.toString(16)).slice(-2); }).join(''); });
    var h = 5381; for (var i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0; return Promise.resolve('f' + h);
  }
  var m = document.getElementById('modal');
  var e = document.createElement('div'); e.textContent = msg;
  m.innerHTML = '<div class="sheet" role="dialog" aria-modal="true"><h2>Conferma cancellazione</h2><p>' + e.innerHTML + '</p>' + (hp ? '<label>Password di cancellazione<input type="text" id="dp" name="conferma-cancellazione" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" data-lpignore="true" data-1p-ignore style="-webkit-text-security:disc;text-security:disc"></label><div id="dperr" class="small" style="color:#ff8f8f;min-height:18px"></div>' : '') + '<div class="foot"><button type="button" class="btn sec2" id="cf-no">Annulla</button><button type="button" class="btn dng" id="cf-yes">' + (label || 'Elimina') + '</button></div></div>';
  m.hidden = false;
  function chiudi() { m.hidden = true; m.innerHTML = ''; }
  document.getElementById('cf-no').onclick = chiudi;
  function vai() { if (!hp) { chiudi(); onYes(); return; } hash(document.getElementById('dp').value).then(function (h) { if (h === hp) { chiudi(); onYes(); } else document.getElementById('dperr').textContent = 'Password errata'; }); }
  document.getElementById('cf-yes').onclick = vai;
  if (hp) { var d = document.getElementById('dp'); d.focus(); d.addEventListener('keydown', function (ev) { if (ev.key === 'Enter') { ev.preventDefault(); vai(); } }); }
};
