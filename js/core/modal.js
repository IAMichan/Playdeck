/* Modale dialogen en bottom sheets. */
(function (App) {
  'use strict';
  const { h, append } = App;
  /* ---------- modal ---------- */
  App.modal = function (content, opts) {
    opts = opts || {};
    const close = () => {
      bg.remove();
      document.removeEventListener('keydown', onKey);
      opts.onClose && opts.onClose();
    };
    const onKey = (e) => { if (e.key === 'Escape') close(); };
    const box = h('div', { class: 'modal' + (opts.wide ? ' wide' : ''), role: 'dialog', 'aria-modal': 'true' });
    const bg = h('div', { class: 'modal-bg', onclick: (e) => { if (e.target === bg && opts.dismiss !== false) close(); } }, box);
    append(box, [typeof content === 'function' ? content(close) : content]);
    document.body.appendChild(bg);
    document.addEventListener('keydown', onKey);
    const f = box.querySelector('.btn.primary, .btn.accent');
    if (f) setTimeout(() => f.focus({ preventScroll: true }), 50);
    return close;
  };

})(window.App);
