/* QR codes: generating (vendor/qrcode.js, MIT) and scanning with the camera
   (BarcodeDetector where available, otherwise vendor/jsqr.js, Apache-2.0, loaded only when needed). */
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
    /** SVG string of a QR code; null if the vendor library is missing. */
    svg(text, cell) {
      if (typeof window.qrcode !== 'function') return null;
      // Codes in capitals, digits and ':' (Nearby) use the compact alphanumeric mode: fewer, bigger modules.
      const alnum = /^[0-9A-Z $%*+\-./:]+$/.test(text);
      // A screen has no dirt or creases: for those codes the lowest error correction is enough, again bigger modules.
      const q = window.qrcode(0, alnum || text.length > 600 ? 'L' : 'M');
      q.addData(text, alnum ? 'Alphanumeric' : 'Byte');
      q.make();
      // a white margin of 4 modules, as the standard asks: cameras find the code much faster
      const n = q.getModuleCount(), c = cell || 4, m = 4;
      let d = '';
      for (let r = 0; r < n; r++) for (let k = 0; k < n; k++) if (q.isDark(r, k)) d += `M${k + m} ${r + m}h1v1h-1z`;
      return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n + 2 * m} ${n + 2 * m}" width="${(n + 2 * m) * c}" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="#fff"/><path d="${d}" fill="#111"/></svg>`;
    },

    /** Opens the camera and returns the first QR text read (or null when cancelled). */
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
            // a sharper picture reads a code on another screen from further away
            const want = { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } };
            stream = await navigator.mediaDevices.getUserMedia({ video: want, audio: false })
              .catch(() => navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false }));
            const track = stream.getVideoTracks()[0];
            try { if (track && track.getCapabilities && (track.getCapabilities().focusMode || []).includes('continuous')) track.applyConstraints({ advanced: [{ focusMode: 'continuous' }] }).catch(() => {}); } catch (e) {}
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
                    // the square in the middle (where the corners point), at up to 720 px: sharp enough
                    // for a dense code, small enough to read several times a second
                    const vw = video.videoWidth, vh = video.videoHeight, side = Math.min(vw, vh), w = Math.min(720, side);
                    cv.width = w; cv.height = w;
                    g.drawImage(video, (vw - side) / 2, (vh - side) / 2, side, side, 0, 0, w, w);
                    const img = g.getImageData(0, 0, w, w);
                    const r = window.jsQR(img.data, w, w, { inversionAttempts: 'dontInvert' });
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
  /** Keeps the screen on while a code is shown (so it doesn't dim while the other player aims). Returns release(). */
  App.qr.keepAwake = function () {
    let lock = null, done = false;
    const get = () => { if (!done && document.visibilityState === 'visible' && navigator.wakeLock) navigator.wakeLock.request('screen').then((l) => { if (done) l.release(); else lock = l; }).catch(() => {}); };
    get();
    document.addEventListener('visibilitychange', get);
    return () => { done = true; document.removeEventListener('visibilitychange', get); if (lock) lock.release().catch(() => {}); lock = null; };
  };
  App.qr.icon = icon;
})(window.App);
