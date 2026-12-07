/* feedback: ideas and bug reports from the app ('Share an idea', 'Report a bug').
   Public edge function (Deno) on Infaris Hosting. The app posts the form (form-encoded, so no CORS preflight);
   this function checks it and mails it to the team in the Playdeck look (mail.js) through Hosting's app mail.

   Spam: the honeypot field _gotcha and messages full of links get a normal "ok" but no mail.
   Limits: per visitor (IP) 5 messages per 10 minutes, on top of the app mail limits of Hosting.

   Variables:   ALLOWED_ORIGINS (public, in infaris.toml), INFARIS_API_URL
   Secrets:     INFARIS_MAIL_KEY (app mail key), FEEDBACK_TO (where the mail goes; comma separated)
                set with: infaris-guard hosting functions secrets set feedback <KEY> --value-stdin */
import { render } from './mail.js';

const MAX = { message: 4000, email: 200, page: 300, language: 10, browser: 400, screen: 40 };
const EMAIL = /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/;
const WINDOW_MS = 10 * 60 * 1000, PER_WINDOW = 5;
const seen = new Map(); // ip -> timestamps (per isolate: best effort, Hosting's app mail limits are the hard stop)

/** Check a submission. Returns { ok: true, fb } or { ok: false, error }; spam gives { ok: true, spam: true }. */
export function parse(form) {
  const get = (k) => String(form.get(k) ?? '').trim();
  if (get('_gotcha')) return { ok: true, spam: true };
  const type = get('type').toLowerCase();
  const kind = type === 'bug' ? 'bug' : type === 'idea' ? 'idea' : null;
  if (!kind) return { ok: false, error: 'type' };
  const message = get('message').replace(/\r\n?/g, '\n');
  if (!message) return { ok: false, error: 'message' };
  if (message.length > MAX.message) return { ok: false, error: 'message_too_long' };
  const email = get('email');
  if (email && (email.length > MAX.email || !EMAIL.test(email))) return { ok: false, error: 'email' };
  if ((message.match(/https?:\/\//gi) || []).length > 3) return { ok: true, spam: true };
  const fb = { kind, message, email };
  if (kind === 'bug') for (const k of ['page', 'language', 'browser', 'screen']) fb[k] = get(k).replace(/\s+/g, ' ').slice(0, MAX[k]);
  return { ok: true, fb };
}

/** True when this IP may send another message now (and counts it). */
export function allow(ip, now = Date.now()) {
  const list = (seen.get(ip) || []).filter((t) => now - t < WINDOW_MS);
  if (list.length >= PER_WINDOW) { seen.set(ip, list); return false; }
  list.push(now);
  seen.set(ip, list);
  if (seen.size > 5000) for (const [k, v] of seen) if (!v.some((t) => now - t < WINDOW_MS)) seen.delete(k);
  return true;
}

/** Send the mail through Hosting's app mail. Returns the status of that call. */
export async function send(env, fb, opts = {}) {
  const mail = render(fb, opts.now);
  const to = env.FEEDBACK_TO.split(',').map((s) => s.trim()).filter(Boolean);
  const res = await (opts.fetch || fetch)(env.INFARIS_API_URL.replace(/\/$/, '') + '/hooks/app/mail/send', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + env.INFARIS_MAIL_KEY },
    body: JSON.stringify({ to, subject: mail.subject, html: mail.html, text: mail.text, fromName: 'Playdeck', ...(fb.email ? { replyTo: fb.email } : {}) }),
  });
  if (!res.ok) console.warn('feedback: app mail returned ' + res.status + ' ' + (await res.text()).slice(0, 200));
  return res.status;
}

/** Handle one request. env: the variables above; opts.fetch and opts.now for tests. */
export async function handle(req, env, opts = {}) {
  const origin = req.headers.get('origin');
  const allowed = (env.ALLOWED_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean);
  const cors = origin && allowed.includes(origin) ? { 'access-control-allow-origin': origin, vary: 'Origin' } : {};
  const reply = (status, body) => Response.json(body, { status, headers: cors });
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: { ...cors, 'access-control-allow-methods': 'POST', 'access-control-allow-headers': 'accept, content-type', 'access-control-max-age': '86400' } });
  if (req.method !== 'POST') return reply(405, { error: 'method_not_allowed' });
  if (origin && !cors['access-control-allow-origin']) return reply(403, { error: 'origin_not_allowed' });
  if (!env.INFARIS_MAIL_KEY || !env.INFARIS_API_URL || !env.FEEDBACK_TO) return reply(500, { error: 'not_configured' });
  if (Number(req.headers.get('content-length') || 0) > 32 * 1024) return reply(413, { error: 'too_large' });

  let form;
  try { form = await req.formData(); } catch { return reply(400, { error: 'invalid_body' }); }
  const r = parse(form);
  if (!r.ok) return reply(400, { error: r.error });
  if (r.spam) return reply(200, { ok: true });

  const ip = req.headers.get('cf-connecting-ip') || (req.headers.get('x-forwarded-for') || '').split(',')[0].trim() || 'unknown';
  if (!allow(ip, opts.now ? opts.now.getTime() : Date.now())) return reply(429, { error: 'rate_limited' });

  try {
    const status = await send(env, r.fb, opts);
    if (status >= 200 && status < 300) return reply(200, { ok: true });
    return reply(status === 429 ? 429 : 502, { error: status === 429 ? 'rate_limited' : 'mail_failed' });
  } catch (e) {
    console.error('feedback', String(e).slice(0, 300));
    return reply(502, { error: 'mail_failed' });
  }
}

export default {
  fetch(req) {
    const env = typeof Deno !== 'undefined' ? Deno.env.toObject() : {};
    return handle(req, env);
  },
};
