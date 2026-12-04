/* Elenco dei moduli della piattaforma.
   Per aggiungere un programma: carica il suo file .html e aggiungi una riga qui sotto.
   Un modulo che vuole mostrare avvisi in home salva in localStorage la chiave
   'piattaforma_alert_<id>' = {items:[{t:'testo', s:'scaduto'|'urgente', g:'tra 12 giorni', d:'AAAA-MM-GG'}]} */
window.MODULI = [
  { id: 'pos', nome: 'POS cantiere', desc: 'Redigi il Piano Operativo di Sicurezza partendo dal PSC', url: 'pos.html', cls: 'pos-mod',
    icon: '<path d="M12 3l8 3v5c0 5-3.4 8.4-8 10-4.600-1.600-8-5-8-10V6z"/><path d="M8.500 12l2.500 2.500 4.500-5"/>' },
  { id: 'archivio', nome: 'Archivio Ditta', desc: 'Attestati, SOA, ISO, White List e scadenze', url: 'archivio.html',
    icon: '<path d="M14 3H7a2 2 0 00-2 2v14a2 2 0 002 2h10a2 2 0 002-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h6"/>' },
  { id: 'scadenziario', nome: 'Scadenziario', desc: 'Le tue scadenze con ripetizione e allarme', url: 'scadenziario.html',
    icon: '<circle cx="12" cy="13" r="7.5"/><path d="M12 9v4.500l3 1.500M9 3h6M5 5l2 2M19 5l-2 2"/>' },
  { id: 'cantieri', nome: 'Cantieri', desc: 'CUP, CIG, CNCE, committente, importi e figure', url: 'cantieri.html',
    icon: '<path d="M3 21h18M5 21V9l7-5 7 5v12"/><path d="M9 21v-6h6v6M9 11h.01M15 11h.01"/>' },
  { id: 'scadenze', nome: 'Scadenze', desc: 'Elenco di tutte le scadenze, invio e-mail', url: 'scadenze.html',
    icon: '<rect x="3.5" y="5" width="17" height="15" rx="2"/><path d="M8 3v4M16 3v4M3.5 10h17M8 14h3M13 14h3M8 17h3"/>' },
  { id: 'personale', nome: 'Personale', desc: 'Schede operai e attestati', url: 'personale.html',
    icon: '<circle cx="9" cy="8" r="3.2"/><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6M16 5.5a3 3 0 010 5.7M18 14.5c1.7.7 3 2.5 3 5.5"/>' },
  { id: 'esterni', nome: 'Scadenze ditte esterne', desc: 'Documenti di autonomi e ditte esterne', url: 'personale.html?v=esterni',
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
  var RIP = { no: 'Non si ripete', '7': 'Ogni settimana', '1m': 'Ogni mese', '3m': 'Ogni 3 mesi', '6m': 'Ogni 6 mesi', '1y': 'Ogni anno' };
  function avanza(s, rip) {
    var d = parse(s); if (!d || !rip || rip === 'no') return s;
    if (rip === '7') { d.setDate(d.getDate() + 7); return iso(d); }
    var mesi = rip === '1y' ? 12 : parseInt(rip, 10), g = d.getDate(); d.setDate(1); d.setMonth(d.getMonth() + mesi);
    var ult = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate(); d.setDate(Math.min(g, ult)); return iso(d);
  }
  function giorni(s) { var d = parse(s); return d ? Math.round((d - oggi()) / 86400000) : null; }
  function txt(g) { return g < 0 ? 'scaduta da ' + (-g) + (g === -1 ? ' giorno' : ' giorni') : g === 0 ? 'scade oggi' : g === 1 ? 'scade domani' : 'tra ' + g + ' giorni'; }
  function dati() { try { var d = JSON.parse(localStorage.getItem('scadenziario_v1')); return d && Array.isArray(d.items) ? d.items : []; } catch (e) { return []; } }
  function alerts() {
    var o = [];
    dati().forEach(function (x) {
      if (x.fatta || !x.allarmi || !x.allarmi.home) return; var g = giorni(x.data); if (g == null) return;
      var a = x.anticipo == null ? 7 : +x.anticipo; if (g > a) return;
      o.push({ t: x.titolo || 'Scadenza', s: g < 0 ? 'scaduto' : 'urgente', g: txt(g), d: x.data, n: x.allarmi.notifica ? 1 : 0, u: 'scadenziario.html#s=' + x.id });
    });
    return o;
  }
  return { RIP: RIP, avanza: avanza, giorni: giorni, txt: txt, parse: parse, iso: iso, dati: dati, alerts: alerts };
})();
