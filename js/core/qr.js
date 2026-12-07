/* QR-codes: maken (vendor/qrcode.js, MIT) en scannen met de camera
   (BarcodeDetector waar beschikbaar, anders vendor/jsqr.js, Apache-2.0, pas geladen bij gebruik). */
(function (App) {
  'use strict';
  const { h, icon } = App;

  function loadScript(src) {
    return new Promise((res, rej) => {
      if (document.querySelector('script[data-src="' + src + '"]')) return res();
      const s = document.createElement('script');
      s.src = src; s.dataset.src = src; s.onload = res; s.onerror = rej;
      document.head.appendChild(s);
    });
  }

  App.qr = {
    /** SVG-string van een QR-code; null als de vendor-bibliotheek ontbreekt. */
    svg(text, cell) {
      if (typeof window.qrcode !== 'function') return null;
      const q = window.qrcode(0, text.length > 600 ? 'L' : 'M');
      q.addData(text, 'Byte');
      q.make();
      const n = q.getModuleCount(), c = cell || 4, m = 2;
      let d = '';
      for (let r = 0; r < n; r++) for (let k = 0; k < n; k++) if (q.isDark(r, k)) d += `M${k + m} ${r + m}h1v1h-1z`;
      return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n + 2 * m} ${n + 2 * m}" width="${(n + 2 * m) * c}" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="#fff"/><path d="${d}" fill="#111"/></svg>`;
    },

    /** Opent de camera en geeft de eerste gelezen QR-tekst terug (of null bij annuleren). */
    scan(opts) {
      opts = opts || {};
      return new Promise((resolve) => {
        let stream = null, stopped = false, detector = null, close;
        const video = h('video', { playsinline: true, muted: true, autoplay: true, class: 'scan-video' });
        const status = h('p', { class: 'sub', style: { textAlign: 'center' } }, App.T('Starting camera…', 'Camera starten…'));
        const paste = h('textarea', { class: 'scan-paste', placeholder: App.T('Or paste the code here…', 'Of plak hier de code…'), rows: 3 });
        const finish = (val) => {
          if (stopped) return;
          stopped = true;
          if (stream) stream.getTracks().forEach((t) => t.stop());
          close();
          resolve(val);
        };
        close = App.modal((c) => [
          h('h2', null, opts.title || App.T('Scan the QR code', 'Scan de QR-code')),
          opts.sub ? h('p', { class: 'sub' }, opts.sub) : null,
          h('div', { class: 'scan-frame' }, video, h('i', { class: 'scan-corners' })),
          status,
          paste,
          h('div', { class: 'actions' },
            h('button', { class: 'btn', onclick: () => finish(null) }, App.T('Cancel', 'Annuleren')),
            h('button', { class: 'btn primary', onclick: () => paste.value.trim() && finish(paste.value.trim()) }, App.T('Use code', 'Gebruik code'))),
        ], { dismiss: false, onClose: () => finish(null) });

        (async () => {
          try {
            stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
            if (stopped) return stream.getTracks().forEach((t) => t.stop());
            video.srcObject = stream;
            await video.play().catch(() => {});
            status.textContent = App.T("Point the camera at the other device's QR code", 'Richt de camera op de QR-code van het andere toestel');
            if ('BarcodeDetector' in window) {
              try { detector = new window.BarcodeDetector({ formats: ['qr_code'] }); } catch (e) { detector = null; }
            }
            if (!detector) await loadScript('js/vendor/jsqr.js');
            const cv = document.createElement('canvas'), g = cv.getContext('2d', { willReadFrequently: true });
            const tick = async () => {
              if (stopped) return;
              if (video.readyState >= 2) {
                try {
                  if (detector) {
                    const codes = await detector.detect(video);
                    if (codes && codes.length) return finish(codes[0].rawValue);
                  } else if (window.jsQR) {
                    const w = Math.min(640, video.videoWidth), hh = Math.round(w * video.videoHeight / video.videoWidth);
                    cv.width = w; cv.height = hh;
                    g.drawImage(video, 0, 0, w, hh);
                    const img = g.getImageData(0, 0, w, hh);
                    const r = window.jsQR(img.data, w, hh, { inversionAttempts: 'dontInvert' });
                    if (r && r.data) return finish(r.data);
                  }
                } catch (e) {}
              }
              setTimeout(tick, 120);
            };
            tick();
          } catch (e) {
            status.textContent = App.T('No access to the camera. Paste the code below, or allow camera access in your browser.', 'Geen toegang tot de camera. Plak de code hieronder, of geef de camera toestemming in je browser.');
          }
        })();
      });
    },
  };
  App.qr.icon = icon;
})(window.App);
