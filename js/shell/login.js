/* Inloggen in de app zelf: e-mailadres, dan de code uit de mail. Geen wachtwoord en geen apart registreren:
   een nieuw adres krijgt met de eerste code een account. Vraagt het account een tweede stap (authenticator-app),
   dan gaat het verder op de gehoste loginpagina van Infaris Auth. */
(function (App) {
  'use strict';
  const { h, icon } = App;
  const S = App.shell;
  const C = App.cloud;
  if (!C) return;

  const RESEND = 30;
  const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  /** Een foutmelding die iets zegt over wat je kunt doen; nooit of een adres bestaat. */
  function problem(e) {
    if (!navigator.onLine || e instanceof TypeError) return 'Geen verbinding. Controleer je internet en probeer het opnieuw.';
    if (e.status === 429 || e.code === 'rate_limited') return e.retryAfter ? 'Te veel pogingen. Probeer het over ' + e.retryAfter + ' seconden opnieuw.' : 'Te veel pogingen. Wacht even en probeer het opnieuw.';
    if (e.code === 'bot_check_failed') return 'De beveiligingscontrole lukte niet. Probeer het opnieuw.';
    if (e.code === 'invalid_code' || (e.status === 400 && e.code !== 'invalid_request')) return 'De code klopt niet of is verlopen.';
    return 'Er ging iets mis. Probeer het opnieuw.';
  }
  const busy = (btn, label) => { btn.disabled = !!label; btn.setAttribute('aria-busy', label ? 'true' : 'false'); btn.querySelector('span').textContent = label || btn.dataset.label; };
  const button = (label, extra) => h('button', { class: 'btn primary block lg', type: 'submit', dataset: { label } }, h('span', null, label), extra || null);

  C.login = function () {
    if (!navigator.onLine) { App.toast('Je bent offline'); return; }
    C.prepareBotCheck().catch(() => {});
    let timer = null;
    const body = h('div', { class: 'login' });
    const close = App.modal(body, { onClose: () => clearInterval(timer) });

    function showEmail(value) {
      clearInterval(timer);
      const input = h('input', { class: 'input', id: 'login-email', type: 'email', name: 'email', autocomplete: 'email', inputmode: 'email', autocapitalize: 'none', spellcheck: 'false', required: true, placeholder: 'jij@voorbeeld.nl', value: value || '', 'aria-describedby': 'login-email-error' });
      const err = h('p', { class: 'login-error', id: 'login-email-error', role: 'alert' });
      const send = button('Stuur me een code', icon('arrowR'));
      const form = h('form', { class: 'login-form', novalidate: true }, 
        h('label', { class: 'login-label', for: 'login-email' }, 'E-mailadres'),
        h('div', { class: 'login-field' }, icon('mail'), input),
        err, send);
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const email = input.value.trim().toLowerCase();
        if (!EMAIL.test(email)) { err.textContent = 'Vul een geldig e-mailadres in.'; input.setAttribute('aria-invalid', 'true'); input.focus(); return; }
        input.removeAttribute('aria-invalid');
        err.textContent = '';
        busy(send, 'Code versturen…');
        try {
          const r = await C.requestCode(email);
          showCode(email, r.codeLength);
        } catch (x) {
          busy(send, null);
          err.textContent = problem(x);
          C.prepareBotCheck().catch(() => {});
        }
      });
      body.replaceChildren(
        S.art('brand', 'ico-art'),
        h('h2', null, 'Inloggen bij Playdeck'),
        h('p', { class: 'sub' }, 'Bewaar je spelers, records en prestaties en speel verder op al je apparaten. Je hebt geen wachtwoord nodig.'),
        form,
        h('div', { class: 'login-new' }, S.art('star', 'login-new-art'),
          h('div', null, h('b', null, 'Nieuw hier?'), h('span', null, 'Je hoeft je niet te registreren. Vul gewoon je e-mailadres in: met je eerste code maken we je account aan.'))),
        h('p', { class: 'login-foot' }, icon('lock'), 'Beveiligd door Infaris Auth, gehost in de EU'));
      setTimeout(() => input.focus({ preventScroll: true }), 80);
    }

    function showCode(email, len) {
      const cells = Array.from({ length: len }, () => h('span', { class: 'cell', 'aria-hidden': 'true' }));
      const input = h('input', { id: 'login-code', name: 'code', type: 'text', inputmode: 'numeric', autocomplete: 'one-time-code', pattern: '[0-9]*', maxlength: len, 'aria-label': 'Code uit de mail, ' + len + ' cijfers', 'aria-describedby': 'login-code-error' });
      const otp = h('div', { class: 'login-otp' }, cells, input);
      const err = h('p', { class: 'login-error', id: 'login-code-error', role: 'alert' });
      const verify = button('Inloggen');
      const again = h('button', { class: 'btn ghost sm', type: 'button' }, 'Nieuwe code');
      const paint = () => {
        const v = input.value, focused = document.activeElement === input;
        cells.forEach((c, i) => {
          c.textContent = v[i] || '';
          c.classList.toggle('filled', !!v[i]);
          c.classList.toggle('active', focused && i === Math.min(v.length, len - 1));
        });
      };
      const countdown = (s) => {
        clearInterval(timer);
        let left = s;
        const tick = () => {
          if (left <= 0) { clearInterval(timer); again.disabled = false; again.textContent = 'Nieuwe code'; return; }
          again.disabled = true;
          again.textContent = 'Nieuwe code over ' + left + ' s';
          left--;
        };
        tick();
        timer = setInterval(tick, 1000);
      };
      const form = h('form', { class: 'login-form', novalidate: true }, otp, err, verify,
        h('div', { class: 'login-links' }, h('button', { class: 'btn ghost sm', type: 'button', onclick: () => showEmail(email) }, 'Ander e-mailadres'), again));
      ['focus', 'blur', 'select', 'keyup'].forEach((t) => input.addEventListener(t, paint));
      input.addEventListener('input', () => {
        const digits = input.value.replace(/\D/g, '').slice(0, len);
        if (digits !== input.value) input.value = digits;
        otp.classList.remove('bad');
        err.textContent = '';
        paint();
        if (digits.length === len) form.requestSubmit();
      });
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (verify.disabled) return;
        const code = input.value;
        if (code.length !== len) { err.textContent = 'Vul alle ' + len + ' cijfers in.'; input.focus(); return; }
        busy(verify, 'Controleren…');
        try {
          const user = await C.verifyCode(code);
          close();
          App.toast('Ingelogd als ' + ((user && user.email) || email));
        } catch (x) {
          busy(verify, null);
          if (x.code === 'mfa_required') { close(); C.signInHosted(); return; }
          err.textContent = problem(x);
          otp.classList.remove('bad');
          void otp.offsetWidth; // opnieuw schudden bij een volgende fout
          otp.classList.add('bad');
          input.value = '';
          input.focus();
          paint();
        }
      });
      again.addEventListener('click', async () => {
        again.disabled = true;
        err.textContent = '';
        try { await C.requestCode(email); App.toast('Er is een nieuwe code verstuurd'); countdown(RESEND); input.value = ''; input.focus(); paint(); }
        catch (x) { err.textContent = problem(x); if (x.retryAfter) countdown(x.retryAfter); else again.disabled = false; C.prepareBotCheck().catch(() => {}); }
      });
      body.replaceChildren(
        S.art('mail', 'ico-art'),
        h('h2', null, 'Check je mail'),
        h('p', { class: 'sub' }, 'We hebben een code van ' + len + ' cijfers gestuurd naar ', h('b', null, email), '. Kijk ook even in je spam.'),
        form);
      countdown(RESEND);
      setTimeout(() => { input.focus({ preventScroll: true }); paint(); }, 80);
    }

    showEmail();
  };
})(window.App);
