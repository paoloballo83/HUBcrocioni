/* Elenco dei moduli della piattaforma.
   Per aggiungere un programma: carica il suo file .html e aggiungi una riga qui sotto.
   Un modulo che vuole mostrare avvisi in home salva in localStorage la chiave
   'piattaforma_alert_<id>' = {items:[{t:'testo', s:'scaduto'|'urgente', g:'tra 12 giorni', d:'AAAA-MM-GG'}]} */
window.MODULI = [
  { id: 'archivio', nome: 'Archivio Ditta', desc: 'Attestati, SOA, ISO, White List e scadenze', url: 'archivio.html',
    icon: '<path d="M14 3H7a2 2 0 00-2 2v14a2 2 0 002 2h10a2 2 0 002-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h6"/>' },
  { id: 'scadenze', nome: 'Scadenze', desc: 'Elenco di tutte le scadenze, invio e-mail', url: 'scadenze.html',
    icon: '<rect x="3.5" y="5" width="17" height="15" rx="2"/><path d="M8 3v4M16 3v4M3.5 10h17M8 14h3M13 14h3M8 17h3"/>' },
  { id: 'personale', nome: 'Personale', desc: 'Schede operai e attestati', url: 'personale.html',
    icon: '<circle cx="9" cy="8" r="3.2"/><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6M16 5.5a3 3 0 010 5.7M18 14.5c1.7.7 3 2.5 3 5.5"/>' },
  { id: 'pos', nome: 'POS', desc: 'Piano Operativo di Sicurezza dal PSC', url: 'pos.html',
    icon: '<path d="M12 3l8 3v6c0 4.5-3.2 8-8 9-4.8-1-8-4.5-8-9V6z"/><path d="M8.5 12l2.5 2.5 4.5-5"/>' },
  { id: 'cantieri', nome: 'Cantieri', desc: 'Documenti e dati per cantiere', url: null, presto: true,
    icon: '<path d="M3 21h18M5 21V9l7-5 7 5v12M10 21v-6h4v6"/>' }
];
