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
          var vp0 = pg.getViewport({ scale: 1 }), sc = Math.min(2, 1600 / Math.max(vp0.width, vp0.height)), vp = pg.getViewport({ scale: sc });
          var c = document.createElement('canvas'); c.width = Math.round(vp.width); c.height = Math.round(vp.height);
          var cx = c.getContext('2d'); cx.fillStyle = '#fff'; cx.fillRect(0, 0, c.width, c.height);
          return pg.render({ canvasContext: cx, viewport: vp }).promise.then(function () {
            return new Promise(function (ok) { c.toBlob(ok, 'image/jpeg', 0.85); });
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
window.aggiungiPdf = aggiungiPdf;
})();
