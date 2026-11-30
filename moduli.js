/* Elenco dei moduli della piattaforma.
   Per aggiungere un programma: carica il suo file .html e aggiungi una riga qui sotto.
   Un modulo che vuole mostrare avvisi in home salva in localStorage la chiave
   'piattaforma_alert_<id>' = {items:[{t:'testo', s:'scaduto'|'urgente', g:'tra 12 giorni', d:'AAAA-MM-GG'}]} */
window.MODULI = [
  { id: 'archivio', nome: 'Archivio Ditta', desc: 'Attestati, SOA, ISO, White List e scadenze', url: 'archivio.html',
    icon: '<path d="M14 3H7a2 2 0 00-2 2v14a2 2 0 002 2h10a2 2 0 002-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h6"/>' },
  { id: 'personale', nome: 'Personale', desc: 'Schede operai e attestati', url: null, presto: true,
    icon: '<circle cx="9" cy="8" r="3.2"/><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6M16 5.5a3 3 0 010 5.7M18 14.5c1.7.7 3 2.5 3 5.5"/>' },
  { id: 'cantieri', nome: 'Cantieri', desc: 'Documenti e dati per cantiere', url: null, presto: true,
    icon: '<path d="M3 21h18M5 21V9l7-5 7 5v12M10 21v-6h4v6"/>' }
];
