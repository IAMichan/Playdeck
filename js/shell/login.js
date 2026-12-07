/* Signing in within the app: email address, then the code from the email. No password and no separate sign-up:
   a new address gets an account with its first code. If the account asks for a second step (authenticator app),
   it continues on the hosted login page of Infaris Auth. */
(function (App) {
  'use strict';
  const { h, icon, T } = App;
  const S = App.shell;
  const C = App.cloud;
  if (!C) return;

  const RESEND = 30;
  const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  /** An error message that says what you can do; never whether an address exists. */
  function problem(e) {
    if (!navigator.onLine || e instanceof TypeError) return T('No connection. Check your internet and try again.', 'Geen verbinding. Controleer je internet en probeer het opnieuw.');
    if (e.status === 429 || e.code === 'rate_limited') return e.retryAfter ? T('Too many attempts. Try again in ', 'Te veel pogingen. Probeer het over ') + e.retryAfter + T(' seconds.', ' seconden opnieuw.') : T('Too many attempts. Wait a moment and try again.', 'Te veel pogingen. Wacht even en probeer het opnieuw.');
    if (e.code === 'bot_check_failed') return T('The security check did not succeed. Please try again.', 'De beveiligingscontrole lukte niet. Probeer het opnieuw.');
    if (e.code === 'invalid_code' || (e.status === 400 && e.code !== 'invalid_request')) return T('The code is wrong or has expired.', 'De code klopt niet of is verlopen.');
    return T('Something went wrong. Please try again.', 'Er ging iets mis. Probeer het opnieuw.');
  }
  const busy = (btn, label) => { btn.disabled = !!label; btn.setAttribute('aria-busy', label ? 'true' : 'false'); btn.querySelector('span').textContent = label || btn.dataset.label; };
  const button = (label, extra) => h('button', { class: 'btn primary block lg', type: 'submit', dataset: { label } }, h('span', null, label), extra || null);

  C.login = function () {
    if (!navigator.onLine) { App.toast(T('You are offline', 'Je bent offline')); return; }
    C.prepareBotCheck().catch(() => {});
    let timer = null;
    const body = h('div', { class: 'login' });
    const close = App.modal(body, { onClose: () => clearInterval(timer) });

    function showEmail(value) {
      clearInterval(timer);
      const input = h('input', { class: 'input', id: 'login-email', type: 'email', name: 'email', autocomplete: 'email', inputmode: 'email', autocapitalize: 'none', spellcheck: 'false', required: true, placeholder: T('you@example.com', 'jij@voorbeeld.nl'), value: value || '', 'aria-describedby': 'login-email-error' });
      const err = h('p', { class: 'login-error', id: 'login-email-error', role: 'alert' });
      const send = button(T('Email me a code', 'Stuur me een code'), icon('arrowR'));
      const form = h('form', { class: 'login-form', novalidate: true }, 
        h('label', { class: 'login-label', for: 'login-email' }, T('Email address', 'E-mailadres')),
        h('div', { class: 'login-field' }, icon('mail'), input),
        err, send);
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const email = input.value.trim().toLowerCase();
        if (!EMAIL.test(email)) { err.textContent = T('Enter a valid email address.', 'Vul een geldig e-mailadres in.'); input.setAttribute('aria-invalid', 'true'); input.focus(); return; }
        input.removeAttribute('aria-invalid');
        err.textContent = '';
        busy(send, T('Sending code…', 'Code versturen…'));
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
        h('h2', null, T('Sign in to Playdeck', 'Inloggen bij Playdeck')),
        h('p', { class: 'sub' }, T('Keep your players, records and achievements and play on across all your devices. No password needed.', 'Bewaar je spelers, records en prestaties en speel verder op al je apparaten. Je hebt geen wachtwoord nodig.')),
        form,
        h('div', { class: 'login-new' }, S.art('star', 'login-new-art'),
          h('div', null, h('b', null, T('New here?', 'Nieuw hier?')), h('span', null, T('No need to sign up. Just enter your email address: your first code creates your account.', 'Je hoeft je niet te registreren. Vul gewoon je e-mailadres in: met je eerste code maken we je account aan.')))),
        h('p', { class: 'login-foot' }, icon('lock'), T('Secured by Infaris Auth, hosted in the EU', 'Beveiligd door Infaris Auth, gehost in de EU')));
      setTimeout(() => input.focus({ preventScroll: true }), 80);
    }

    function showCode(email, len) {
      const cells = Array.from({ length: len }, () => h('span', { class: 'cell', 'aria-hidden': 'true' }));
      const input = h('input', { id: 'login-code', name: 'code', type: 'text', inputmode: 'numeric', autocomplete: 'one-time-code', pattern: '[0-9]*', maxlength: len, 'aria-label': T('Code from the email, ', 'Code uit de mail, ') + len + T(' digits', ' cijfers'), 'aria-describedby': 'login-code-error' });
      const otp = h('div', { class: 'login-otp' }, cells, input);
      const err = h('p', { class: 'login-error', id: 'login-code-error', role: 'alert' });
      const verify = button(T('Sign in', 'Inloggen'));
      const again = h('button', { class: 'btn ghost sm', type: 'button' }, T('New code', 'Nieuwe code'));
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
          if (left <= 0) { clearInterval(timer); again.disabled = false; again.textContent = T('New code', 'Nieuwe code'); return; }
          again.disabled = true;
          again.textContent = T('New code in ', 'Nieuwe code over ') + left + ' s';
          left--;
        };
        tick();
        timer = setInterval(tick, 1000);
      };
      const form = h('form', { class: 'login-form', novalidate: true }, otp, err, verify,
        h('div', { class: 'login-links' }, h('button', { class: 'btn ghost sm', type: 'button', onclick: () => showEmail(email) }, T('Use another email', 'Ander e-mailadres')), again));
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
        if (code.length !== len) { err.textContent = T('Enter all ', 'Vul alle ') + len + T(' digits.', ' cijfers in.'); input.focus(); return; }
        busy(verify, T('Checking…', 'Controleren…'));
        try {
          const user = await C.verifyCode(code);
          close();
          App.toast(T('Signed in as ', 'Ingelogd als ') + ((user && user.email) || email));
        } catch (x) {
          busy(verify, null);
          if (x.code === 'mfa_required') { close(); C.signInHosted(); return; }
          err.textContent = problem(x);
          otp.classList.remove('bad');
          void otp.offsetWidth; // shake again on a next error
          otp.classList.add('bad');
          input.value = '';
          input.focus();
          paint();
        }
      });
      again.addEventListener('click', async () => {
        again.disabled = true;
        err.textContent = '';
        try { await C.requestCode(email); App.toast(T('A new code has been sent', 'Er is een nieuwe code verstuurd')); countdown(RESEND); input.value = ''; input.focus(); paint(); }
        catch (x) { err.textContent = problem(x); if (x.retryAfter) countdown(x.retryAfter); else again.disabled = false; C.prepareBotCheck().catch(() => {}); }
      });
      body.replaceChildren(
        S.art('mail', 'ico-art'),
        h('h2', null, T('Check your email', 'Check je mail')),
        h('p', { class: 'sub' }, T('We sent a ' + len + '-digit code to ', 'We hebben een code van ' + len + ' cijfers gestuurd naar '), h('b', null, email), T('. Check your spam folder too.', '. Kijk ook even in je spam.')),
        form);
      countdown(RESEND);
      setTimeout(() => { input.focus({ preventScroll: true }); paint(); }, 80);
    }

    showEmail();
  };
})(window.App);
