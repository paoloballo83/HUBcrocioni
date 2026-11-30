/* Personale – schede dei lavoratori. Gli attestati arrivano dall'Archivio Ditta (stesso dispositivo):
   un documento appartiene a una persona se l'intestatario contiene il suo nome e cognome. */
(function () {
'use strict';
var KEY = 'personale_v1', AK = 'archivio_ditta_v1';
var OBBL = [
  ['Formazione generale', ['formazione generale lavoratori']],
  ['Formazione specifica', ['formazione specifica lavoratori', 'aggiornamento formazione lavoratori']],
  ['Idoneità sanitaria', ['giudizio di idoneità alla mansione']]
];
var CAMPI = [
  { k: 'nome', label: 'Nome e cognome', req: true }, { k: 'mansione', label: 'Mansione (es. muratore, operaio, preposto)' },
  { k: 'assunzione', label: 'Data di assunzione', type: 'date' }, { k: 'nascita', label: 'Data di nascita', type: 'date' },
  { k: 'cf', label: 'Codice fiscale' }, { k: 'telefono', label: 'Telefono' }, { k: 'note', label: 'Note', area: true }
];

function $(s) { return document.querySelector(s); }
function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
function pad(n) { return (n < 10 ? '0' : '') + n; }
function parse(s) { if (!s || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return null; var p = s.split('-'), d = new Date(+p[0], +p[1] - 1, +p[2]); return isNaN(d) ? null : d; }
function today() { var d = new Date(); return new Date(d.getFullYear(), d.getMonth(), d.getDate()); }
function fmt(s) { var d = parse(s); return d ? pad(d.getDate()) + '/' + pad(d.getMonth() + 1) + '/' + d.getFullYear() : '—'; }
function days(s) { var d = parse(s); return d ? Math.round((d - today()) / 86400000) : null; }
var toastT;
function toast(m) { var t = $('#toast'); t.textContent = m; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(function () { t.hidden = true; }, 2600); }
function copy(txt) {
  var done = function () { toast('Copiato'); };
  if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt).then(done, fallback); else fallback();
  function fallback() { var t = document.createElement('textarea'); t.value = txt; t.style.position = 'fixed'; t.style.opacity = '0'; document.body.appendChild(t); t.select(); try { document.execCommand('copy'); done(); } catch (e) { toast('Copia non riuscita'); } t.remove(); }
}

/* ---- dati */
var P = { persone: [] };
function load() { try { P = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { P = {}; } P.persone = Array.isArray(P.persone) ? P.persone : []; }
function save() { try { localStorage.setItem(KEY, JSON.stringify(P)); } catch (e) { toast('Memoria piena'); } render(); }
function arch() { try { var a = JSON.parse(localStorage.getItem(AK)) || {}; return { docs: Array.isArray(a.docs) ? a.docs : [], avviso: a.settings && +a.settings.avviso > 0 ? +a.settings.avviso : 60 }; } catch (e) { return { docs: [], avviso: 60 }; } }
function toks(s) { return String(s || '').toLowerCase().replace(/[^a-zàèéìòù' ]/g, ' ').split(/\s+/).filter(Boolean); }
function docsDi(p, A) {
  var t = toks(p.nome); if (!t.length) return [];
  return A.docs.filter(function (d) { var x = toks(d.intestatario); return x.length && t.every(function (w) { return x.indexOf(w) >= 0; }); });
}
function stato(d, avv) { var g = days(d.scadenza); if (g === null) return 'senza'; if (g < 0) return 'scaduto'; return g <= avv ? 'urgente' : 'valido'; }
function giorniTxt(d) {
  var g = days(d.scadenza); if (g === null) return 'nessuna scadenza';
  if (g < 0) return 'scaduto da ' + (-g) + (g === -1 ? ' giorno' : ' giorni'); if (g === 0) return 'scade oggi';
  return 'tra ' + g + (g === 1 ? ' giorno' : ' giorni');
}
function mancanti(docs) {
  var tipi = docs.map(function (d) { return String(d.tipo || '').toLowerCase(); });
  return OBBL.filter(function (o) { return !o[1].some(function (t) { return tipi.indexOf(t) >= 0; }); }).map(function (o) { return o[0]; });
}
function riepilogo(p, A) {
  var docs = docsDi(p, A), sc = 0, ur = 0;
  docs.forEach(function (d) { var s = stato(d, A.avviso); if (s === 'scaduto') sc++; else if (s === 'urgente') ur++; });
  var man = mancanti(docs);
  var cls = sc ? 'st-scaduto' : ur ? 'st-urgente' : (man.length ? 'st-prossimo' : 'st-ok');
  var txt = sc ? sc + (sc === 1 ? ' attestato scaduto' : ' attestati scaduti') : ur ? ur + (ur === 1 ? ' in scadenza' : ' in scadenza') : man.length ? 'Mancano: ' + man.join(', ') : 'Attestati in regola';
  return { docs: docs, sc: sc, ur: ur, man: man, cls: cls, txt: txt, sort: sc ? 0 : ur ? 1 : man.length ? 2 : 3 };
}

/* ---- viste */
function render() {
  var A = arch(), h = '<div class="dhead" style="align-items:center"><h1 style="flex:1">Personale</h1><button class="btn" data-act="nuova">+ Persona</button></div>';
  var righe = P.persone.map(function (p) { return { p: p, r: riepilogo(p, A) }; });
  var prob = righe.filter(function (x) { return x.r.sc || x.r.ur; }).length;
  if (prob) h += '<div class="banner ' + (righe.some(function (x) { return x.r.sc; }) ? 'red' : 'org') + '"><div class="bt">' + prob + (prob === 1 ? ' persona con attestati scaduti o in scadenza' : ' persone con attestati scaduti o in scadenza') + '<small>Apri la scheda per vedere quali.</small></div></div>';
  // nomi presenti negli attestati ma non ancora in elenco
  var noti = {}, nuovi = [];
  A.docs.forEach(function (d) {
    var n = (d.intestatario || '').trim(); if (!n) return;
    var cat = String(d.categoria || '');
    if (!/Corsi|Idoneit/.test(cat)) return;
    if (P.persone.some(function (p) { return docsDi(p, { docs: [d] }).length; })) return;
    var kk = toks(n).sort().join(' '); if (!noti[kk]) { noti[kk] = 1; nuovi.push(n); }
  });
  if (nuovi.length) h += '<div class="box"><h3>Trovati negli attestati</h3><p class="muted small">Queste persone hanno attestati nell\'archivio ma non sono ancora nell\'elenco.</p><div class="tags">' +
    nuovi.map(function (n) { return '<button class="chip" data-act="agg" data-v="' + esc(n) + '">+ ' + esc(n) + '</button>'; }).join('') + '</div></div>';
  if (!righe.length) { $('#main').innerHTML = h + '<div class="empty"><h3>Nessuna persona in elenco</h3><p>Aggiungi i lavoratori. Gli attestati caricati nell\'Archivio Ditta si collegano da soli, se il nome dell\'intestatario coincide.</p><button class="btn" data-act="nuova">Aggiungi la prima persona</button></div>'; return; }
  righe.sort(function (a, b) { return a.r.sort - b.r.sort || a.p.nome.localeCompare(b.p.nome, 'it'); });
  $('#main').innerHTML = h + '<div class="list">' + righe.map(function (x) {
    return '<div class="row ' + x.r.cls + '" data-act="apri" data-id="' + esc(x.p.id) + '" style="cursor:pointer"><div class="bar"></div><div class="rmain"><div class="rt">' + esc(x.p.nome) + '</div><div class="rs">' + esc(x.p.mansione || '—') + ' · ' + x.r.docs.length + (x.r.docs.length === 1 ? ' attestato' : ' attestati') + '</div></div>' +
      '<div class="rd"><span>' + esc(x.r.txt) + '</span></div></div>';
  }).join('') + '</div>';
}

function openModal(html) { var m = $('#modal'); m.innerHTML = '<div class="sheet" role="dialog" aria-modal="true">' + html + '</div>'; m.hidden = false; }
function closeModal() { var m = $('#modal'); m.hidden = true; m.innerHTML = ''; }
function form(p) {
  var v = p || {};
  openModal('<h2>' + (p ? 'Modifica persona' : 'Nuova persona') + '</h2><form id="frm" novalidate>' + CAMPI.map(function (f) {
    return '<label>' + f.label + (f.area ? '<textarea name="' + f.k + '">' + esc(v[f.k] || '') + '</textarea>' : '<input name="' + f.k + '"' + (f.type ? ' type="' + f.type + '"' : '') + ' value="' + esc(v[f.k] || '') + '">') + '</label>';
  }).join('') + '<div class="foot"><button type="button" class="btn sec2" data-act="chiudi">Annulla</button><button class="btn" type="submit">Salva</button></div></form>');
  $('#frm').addEventListener('submit', function (ev) {
    ev.preventDefault(); var o = {}; CAMPI.forEach(function (f) { o[f.k] = $('#frm').elements[f.k].value.trim(); });
    if (!o.nome) { toast('Scrivi nome e cognome'); return; }
    if (p) Object.keys(o).forEach(function (k) { p[k] = o[k]; }); else { o.id = uid(); P.persone.push(o); }
    closeModal(); save(); toast('Salvato');
  });
}
function scheda(id) {
  var p = P.persone.filter(function (x) { return x.id === id; })[0]; if (!p) return;
  var A = arch(), r = riepilogo(p, A);
  var kv = function (k, val, cp) { return val ? '<dt>' + k + '</dt><dd>' + esc(val) + '</dd>' + (cp ? '<button type="button" class="btn sec2 cp" data-act="cp" data-v="' + esc(val) + '">Copia</button>' : '<span></span>') : ''; };
  var docs = r.docs.slice().sort(function (a, b) { var x = days(a.scadenza), y = days(b.scadenza); if (x === null) return 1; if (y === null) return -1; return x - y; });
  var col = { scaduto: 'red', urgente: 'org', valido: 'grn', senza: '' };
  openModal('<h2>' + esc(p.nome) + '</h2>' + (p.mansione ? '<p class="muted" style="margin:-8px 0 12px">' + esc(p.mansione) + '</p>' : '') +
    '<dl class="dl">' + kv('Nome', p.nome, 1) + kv('Codice fiscale', p.cf, 1) + kv('Nato il', p.nascita ? fmt(p.nascita) : '', 1) + kv('Assunto il', p.assunzione ? fmt(p.assunzione) : '', 1) + kv('Telefono', p.telefono, 1) + kv('Note', p.note, 0) + '</dl>' +
    '<h3 style="margin:4px 0 8px">Attestati</h3>' +
    (docs.length ? '<div class="list" style="margin-bottom:12px">' + docs.map(function (d) {
      var s = stato(d, A.avviso);
      return '<div class="kv"><div style="cursor:default"><div class="k">' + esc(d.tipo || 'Documento') + (d.numero ? ' · n. ' + esc(d.numero) : '') + '</div><div class="v">' + (d.scadenza ? fmt(d.scadenza) : 'Nessuna scadenza') + '</div></div><span class="pill ' + col[s] + '">' + giorniTxt(d) + '</span></div>';
    }).join('') + '</div>' : '<p class="muted small">Nessun attestato collegato a questo nome.</p>') +
    (r.man.length ? '<div class="banner amb" style="margin-bottom:12px"><div class="bt">Mancano nell\'archivio<small>' + esc(r.man.join(', ')) + '</small></div></div>' : '') +
    '<div class="bar-actions"><a class="btn sm" href="archivio.html">Vai all\'Archivio</a><button class="btn sm sec2" data-act="mod" data-id="' + esc(id) + '">Modifica</button></div>' +
    '<div class="foot" style="justify-content:space-between"><button class="btn dng sm" data-act="del" data-id="' + esc(id) + '">Elimina</button><button class="btn sec2" data-act="chiudi">Chiudi</button></div>');
}
var ACT = {
  nuova: function () { form(null); },
  apri: function (d) { scheda(d.id); },
  mod: function (d) { var p = P.persone.filter(function (x) { return x.id === d.id; })[0]; closeModal(); form(p); },
  agg: function (d) { P.persone.push({ id: uid(), nome: d.v }); save(); toast('Aggiunto'); },
  del: function (d) {
    var p = P.persone.filter(function (x) { return x.id === d.id; })[0];
    openModal('<h2>Conferma</h2><p>Eliminare la scheda di ' + esc(p.nome) + '? Gli attestati nell\'Archivio non vengono toccati.</p><div class="foot"><button class="btn sec2" data-act="chiudi">Annulla</button><button class="btn dng" id="y">Elimina</button></div>');
    $('#y').addEventListener('click', function () { P.persone = P.persone.filter(function (x) { return x.id !== d.id; }); closeModal(); save(); toast('Eliminata'); });
  },
  cp: function (d) { copy(d.v); },
  chiudi: closeModal
};
document.addEventListener('click', function (ev) {
  var t = ev.target.closest('[data-act]'); if (!t) { if (ev.target.id === 'modal') closeModal(); return; }
  var a = ACT[t.getAttribute('data-act')]; if (!a) return; ev.preventDefault();
  a({ v: t.getAttribute('data-v'), id: t.getAttribute('data-id') });
});
document.addEventListener('keydown', function (ev) { if (ev.key === 'Escape' && !$('#modal').hidden) closeModal(); });
load(); render();
if ('serviceWorker' in navigator && location.protocol.indexOf('http') === 0) navigator.serviceWorker.register('sw.js').catch(function () { });
})();
