/* Share card: a result as an image (PNG), drawn on a canvas, no server.
   App.shareCard.render(o) → Promise<Blob>; App.shareCard.share(o) shares it via the device's
   share sheet, or shows it in a dialog to save or copy.
   o = { game?, kicker, title, big, sub?, grid?: ['🟧⬛…'], lines?: [[label, value]], url? } */
(function (App) {
  'use strict';
  const T = App.T;
  const W = 1080, H = 1350;
  const INK = '#231F2A', PAPER = '#FBF6EA', MUTED = '#6B6474';
  const FONT = '"Inter", system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
  const EMOJI = '"Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';

  /** SVG markup → image. */
  function svgImage(svg, size) {
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      const src = svg.startsWith('<svg') ? svg : `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" width="${size}" height="${size}">${svg}</svg>`;
      img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(src.replace('<svg ', src.includes('xmlns=') ? '<svg ' : '<svg xmlns="http://www.w3.org/2000/svg" '));
    });
  }
  /** Shrinks the font until the text fits. */
  function fit(ctx, text, max, size, weight, family) {
    let s = size;
    do { ctx.font = `${weight} ${s}px ${family || FONT}`; s -= 2; } while (ctx.measureText(text).width > max && s > 18);
    return text;
  }
  function roundRect(ctx, x, y, w, hh, r) {
    ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + hh, r); ctx.arcTo(x + w, y + hh, x, y + hh, r);
    ctx.arcTo(x, y + hh, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }

  async function render(o) {
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    const ctx = c.getContext('2d');
    const game = o.game || null;
    // category colours are CSS variables; the canvas needs the real colour
    let col = (game && App.CATS[game.cat] && App.CATS[game.cat].color) || '#F2C641';
    const v = /^var\((--[\w-]+)\)$/.exec(col);
    if (v) col = getComputedStyle(document.documentElement).getPropertyValue(v[1]).trim() || '#F2C641';
    try { if (document.fonts && document.fonts.ready) await document.fonts.ready; } catch (e) {}

    // background: category colour with a light diagonal, a paper card on top
    ctx.fillStyle = col; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = 'rgba(255,255,255,.14)';
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(W * 0.7, 0); ctx.lineTo(0, H * 0.62); ctx.closePath(); ctx.fill();
    const cx = 60, cy = 60, cw = W - 120, ch = H - 120;
    ctx.fillStyle = 'rgba(35,31,42,.22)'; roundRect(ctx, cx + 10, cy + 14, cw, ch, 44); ctx.fill();
    ctx.fillStyle = PAPER; roundRect(ctx, cx, cy, cw, ch, 44); ctx.fill();
    ctx.lineWidth = 6; ctx.strokeStyle = INK; ctx.stroke();

    // game art
    let y = cy + 70;
    const art = game && (game.art || (App.GAME_ART || {})[game.id]);
    const logo = art ? null : await fetch('icons/icon.svg').then((r) => (r.ok ? r.text() : '')).catch(() => '');
    const img = art ? await svgImage(art, 220) : logo ? await svgImage(logo, 220) : null;
    if (img) ctx.drawImage(img, W / 2 - 110, y, 220, 220);
    y += 220 + 70;

    ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = MUTED;
    fit(ctx, (o.kicker || '').toUpperCase(), cw - 120, 34, 700);
    ctx.fillText((o.kicker || '').toUpperCase(), W / 2, y);
    y += 82;
    ctx.fillStyle = INK;
    fit(ctx, o.title || '', cw - 120, 76, 800);
    ctx.fillText(o.title || '', W / 2, y);
    y += 40;

    // the big result in a pill
    if (o.big) {
      fit(ctx, o.big, cw - 220, 120, 800);
      const bw = Math.min(cw - 120, ctx.measureText(o.big).width + 120), bh = 170;
      y += 20;
      ctx.fillStyle = col; roundRect(ctx, W / 2 - bw / 2, y, bw, bh, 36); ctx.fill();
      ctx.lineWidth = 5; ctx.strokeStyle = INK; ctx.stroke();
      ctx.fillStyle = INK; ctx.fillText(o.big, W / 2, y + bh / 2 + 42);
      y += bh + 66;
    }
    if (o.sub) {
      ctx.fillStyle = MUTED; fit(ctx, o.sub, cw - 120, 40, 600);
      ctx.fillText(o.sub, W / 2, y); y += 40;
    }

    // emoji grid or label/value lines, in the space that is left
    const bottom = cy + ch - 120;
    if (o.grid && o.grid.length) {
      const rows = o.grid.slice(0, 10);
      const size = Math.min(72, Math.floor((bottom - y - 20) / rows.length * 0.8));
      ctx.font = `${size}px ${EMOJI}`;
      const lh = size * 1.18;
      let gy = y + Math.max(20, (bottom - y - rows.length * lh) / 2) + size;
      rows.forEach((r) => { ctx.fillText(r, W / 2, gy); gy += lh; });
    } else if (o.lines && o.lines.length) {
      const rows = o.lines.slice(0, 8);
      const lh = Math.min(70, (bottom - y - 20) / rows.length);
      let ly = y + 30 + lh / 2;
      rows.forEach(([a, b]) => {
        ctx.textAlign = 'left'; ctx.fillStyle = INK; fit(ctx, a, cw * 0.55, Math.min(40, lh * 0.6), 600, a.match(/\p{Extended_Pictographic}/u) ? EMOJI + ',' + FONT : FONT); ctx.fillText(a, cx + 90, ly);
        ctx.textAlign = 'right'; ctx.fillStyle = MUTED; fit(ctx, b || '', cw * 0.32, Math.min(40, lh * 0.6), 700); ctx.fillText(b || '', cx + cw - 90, ly);
        ly += lh;
      });
      ctx.textAlign = 'center';
    }

    // footer
    ctx.fillStyle = INK; ctx.fillRect(cx + 90, cy + ch - 110, cw - 180, 3);
    ctx.font = `800 40px ${FONT}`; ctx.fillText('Playdeck', W / 2, cy + ch - 50);
    ctx.fillStyle = MUTED; ctx.font = `600 28px ${FONT}`;
    ctx.fillText((o.url || location.host || 'playdeck.infaris.app').replace(/^https?:\/\//, '').replace(/\/$/, ''), W / 2, cy + ch - 14);

    return new Promise((resolve, reject) => c.toBlob((b) => (b ? resolve(b) : reject(new Error('toBlob'))), 'image/png'));
  }

  /** Shares the card as an image; without file sharing it shows the image to save or copy. */
  async function share(o) {
    let blob;
    try { blob = await render(o); } catch (e) { App.toast(T('Could not make the image', 'Plaatje maken lukte niet')); return 'error'; }
    const name = 'playdeck-' + ((o.game && o.game.id) || 'result') + '.png';
    const file = typeof File === 'function' ? new File([blob], name, { type: 'image/png' }) : null;
    if (file && navigator.canShare && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file], title: 'Playdeck', text: o.text || '' }); return 'shared'; }
      catch (e) { if (e && e.name === 'AbortError') return 'aborted'; }
    }
    const url = URL.createObjectURL(blob);
    App.modal((close) => [
      App.h('h2', null, T('Your result', 'Je uitslag')),
      App.h('p', { class: 'sub' }, T('Save the image or copy it, then paste it in a chat.', 'Bewaar het plaatje of kopieer het en plak het in een chat.')),
      App.h('img', { class: 'share-card-img', src: url, alt: o.title || 'Playdeck' }),
      App.h('div', { class: 'actions' },
        window.ClipboardItem && navigator.clipboard && navigator.clipboard.write ? App.h('button', { class: 'btn', onclick: () => navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]).then(() => App.toast(T('Image copied', 'Plaatje gekopieerd')), () => App.toast(T('Copying is not possible here', 'Kopiëren kan hier niet'))) }, App.icon('copy'), T('Copy', 'Kopieer')) : null,
        App.h('a', { class: 'btn primary', href: url, download: name, onclick: () => setTimeout(close, 300) }, App.icon('share'), T('Save', 'Bewaar'))),
    ], { onClose: () => setTimeout(() => URL.revokeObjectURL(url), 1000) });
    return 'shown';
  }

  App.shareCard = { render, share };
})(window.App);
