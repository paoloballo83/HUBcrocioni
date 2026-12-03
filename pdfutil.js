/* Utilità PDF condivise (Archivio e Personale). */
(function () {
'use strict';
function loadScript(src) { return new Promise(function (ok, ko) { var s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = function () { ko(new Error('Rete non disponibile')); }; document.head.appendChild(s); }); }
/* Aggiunge un PDF a un documento pdf-lib. I PDF protetti (comuni nei documenti ufficiali) con pdf-lib
   verrebbero copiati come pagine BIANCHE: in quel caso le pagine vengono disegnate con pdf.js e inserite come immagini. */
var PDFJS_V = '3.11.174', PDFJS_B = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/' + PDFJS_V + '/';
function caricaPdfjs() {
  if (window.pdfjsLib && window.pdfjsLib.GlobalWorkerOptions.workerSrc) return Promise.resolve(window.pdfjsLib);
  return loadScript(PDFJS_B + 'pdf.min.js').then(function () {
    return fetch(PDFJS_B + 'pdf.worker.min.js').then(function (r) { return r.text(); }).then(function (t) {
      window.pdfjsLib.GlobalWorkerOptions.workerSrc = URL.createObjectURL(new Blob([t], { type: 'application/javascript' }));
      return window.pdfjsLib;
    });
  });
}
function pdfComeImmagini(out, bytes) {
  return caricaPdfjs().then(function (lib) {
    return lib.getDocument({ data: new Uint8Array(bytes.slice ? bytes.slice(0) : bytes) }).promise.then(function (doc) {
      var seq = Promise.resolve();
      for (var n = 1; n <= doc.numPages; n++) (function (n) {
        seq = seq.then(function () { return doc.getPage(n); }).then(function (pg) {
          var vp0 = pg.getViewport({ scale: 1 }), sc = Math.min(2, 1500 / Math.max(vp0.width, vp0.height)), vp = pg.getViewport({ scale: sc });
          var c = document.createElement('canvas'); c.width = Math.round(vp.width); c.height = Math.round(vp.height);
          var cx = c.getContext('2d'); cx.fillStyle = '#fff'; cx.fillRect(0, 0, c.width, c.height);
          return pg.render({ canvasContext: cx, viewport: vp }).promise.then(function () {
            return new Promise(function (ok) { c.toBlob(ok, 'image/jpeg', 0.72); });
          }).then(function (b) { return b.arrayBuffer(); }).then(function (ab) { return out.embedJpg(ab); }).then(function (img) {
            var p = out.addPage([vp0.width, vp0.height]); p.drawImage(img, { x: 0, y: 0, width: vp0.width, height: vp0.height });
          });
        });
      })(n);
      return seq;
    });
  });
}
function aggiungiPdf(out, PL, bytes) {
  return PL.PDFDocument.load(bytes, { ignoreEncryption: true }).then(function (src) {
    if (src.isEncrypted) return pdfComeImmagini(out, bytes);
    return out.copyPages(src, src.getPageIndices()).then(function (pp) { pp.forEach(function (p) { out.addPage(p); }); });
  });
}

/* Lettura automatica di un documento (PDF o foto) con la chiave API salvata: restituisce tipo, numero, ente, date e note. */
function leggiDocumentoAI(file, tipi) {
  var key = ''; try { key = localStorage.getItem('archivio_ditta_apikey') || ''; } catch (e) { }
  if (!key) return Promise.reject(new Error('nokey'));
  var pdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name), mt = pdf ? 'application/pdf' : file.type;
  if (!pdf && !/^image\/(jpeg|png|gif|webp)$/.test(mt)) return Promise.reject(new Error('Formato non leggibile in automatico'));
  if (file.size > 10 * 1048576) return Promise.reject(new Error('File oltre 10 MB'));
  var model = 'claude-sonnet-5-5'; try { var a = JSON.parse(localStorage.getItem('archivio_ditta_v1')); if (a && a.settings && a.settings.model) model = a.settings.model; } catch (e) { }
  return new Promise(function (ok, ko) { var r = new FileReader(); r.onload = function () { ok(String(r.result).split(',')[1]); }; r.onerror = function () { ko(new Error('File non leggibile')); }; r.readAsDataURL(file); }).then(function (data) {
    var prompt = 'Leggi questo documento di un lavoratore autonomo o di una ditta esterna di un cantiere edile italiano (DURC, visura, polizza, idoneità, attestato, documento di identità, ecc.). Rispondi SOLO con un oggetto JSON con queste chiavi: ' +
      '"tipo" (se coincide con uno di questi usa il testo esatto: ' + (tipi || []).join('; ') + '; altrimenti una breve descrizione), "intestatario" (persona o ditta a cui è intestato), "numero" (numero del documento, della polizza o del protocollo), "ente" (ente che lo ha emesso), ' +
      '"data_emissione" (AAAA-MM-GG), "data_scadenza" (AAAA-MM-GG, SOLO se scritta nel documento; per il DURC la validità scritta), "note" (max 120 caratteri di dati utili). Non inventare nulla: se un dato non c\'è, usa una stringa vuota.';
    return fetch('https://api.anthropic.com/v1/messages', { method: 'POST', headers: { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' },
      body: JSON.stringify({ model: model, max_tokens: 800, messages: [{ role: 'user', content: [{ type: pdf ? 'document' : 'image', source: { type: 'base64', media_type: mt, data: data } }, { type: 'text', text: prompt }] }] }) });
  }).then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error((j.error && j.error.message) || 'Errore ' + r.status); return j; }); })
    .then(function (j) { var t = (j.content || []).map(function (c) { return c.text || ''; }).join(''), m = t.match(/\{[\s\S]*\}/); if (!m) throw new Error('Risposta non leggibile'); return JSON.parse(m[0]); });
}
window.leggiDocumentoAI = leggiDocumentoAI;
window.aggiungiPdf = aggiungiPdf;
window.caricaPdfjs = caricaPdfjs;
})();
