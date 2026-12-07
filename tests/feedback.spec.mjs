import { test, expect } from '@playwright/test';
import { handle, parse } from '../server/functions/feedback/index.js';
import { render } from '../server/functions/feedback/mail.js';

/* The ideas-and-bugs function (server/functions/feedback) without Hosting: a mocked app mail endpoint. */

const env = { INFARIS_API_URL: 'https://hosting.test', INFARIS_MAIL_KEY: 'imk_test', FEEDBACK_TO: 'team@example.com', ALLOWED_ORIGINS: 'https://playdeck.infaris.app' };
const ORIGIN = 'https://playdeck.infaris.app';
let ipCounter = 0;
const post = (fields, headers = {}) => new Request('https://fn.test/', {
  method: 'POST',
  headers: { origin: ORIGIN, 'cf-connecting-ip': '10.0.0.' + ++ipCounter, ...headers },
  body: new URLSearchParams(fields),
});
function mailer(status = 202) {
  const calls = [];
  return { calls, fetch: async (url, init) => { calls.push({ url, init, body: JSON.parse(init.body) }); return new Response('{}', { status }); } };
}

test.describe('feedback function', () => {
  test('an idea is mailed to the team in the Playdeck look, with the sender as reply-to', async () => {
    const m = mailer();
    const res = await handle(post({ type: 'Idea', message: 'A crossword game\nwith daily puzzles', email: 'player@example.com', _gotcha: '' }), env, { fetch: m.fetch, now: new Date('2026-12-07T14:48:00Z') });
    expect(res.status).toBe(200);
    expect(res.headers.get('access-control-allow-origin')).toBe(ORIGIN);
    expect(m.calls).toHaveLength(1);
    const { url, init, body } = m.calls[0];
    expect(url).toBe('https://hosting.test/hooks/app/mail/send');
    expect(init.headers.Authorization).toBe('Bearer imk_test');
    expect(body).toMatchObject({ to: ['team@example.com'], subject: 'Idee: A crossword game', fromName: 'Playdeck', replyTo: 'player@example.com' });
    expect(body.html).toContain('Nieuw idee voor Playdeck');
    expect(body.html).toContain('#F4ECDD'); // paper background
    expect(body.html).toContain('icons/icon-192.png');
    expect(body.html).toContain('7 december 2026 om 15:48');
    expect(body.html).toContain('mailto:player@example.com');
    expect(body.text).toContain('A crossword game\nwith daily puzzles');
  });

  test('a bug carries its details; without an address there is no reply button', async () => {
    const m = mailer();
    const res = await handle(post({ type: 'Bug', message: 'The timer keeps running', email: '', page: '#/play/chess', language: 'en', browser: 'Safari', screen: '390x844 @3x' }), env, { fetch: m.fetch });
    expect(res.status).toBe(200);
    const { body } = m.calls[0];
    expect(body.subject).toBe('Bug: The timer keeps running');
    expect(body.replyTo).toBeUndefined();
    expect(body.html).toContain('#/play/chess');
    expect(body.html).toContain('390x844 @3x');
    expect(body.html).not.toContain('mailto:');
  });

  test('what a visitor types never becomes HTML', () => {
    const { html } = render({ kind: 'idea', message: '<img src=x onerror=alert(1)> & "quotes"', email: 'a"b@example.com' });
    expect(html).not.toContain('<img src=x');
    expect(html).toContain('&lt;img src=x onerror=alert(1)&gt; &amp; &quot;quotes&quot;');
  });

  test('spam gets an ok but no mail; bad input is refused', async () => {
    const m = mailer();
    expect((await handle(post({ type: 'Idea', message: 'hi', _gotcha: 'filled' }), env, { fetch: m.fetch })).status).toBe(200);
    expect((await handle(post({ type: 'Idea', message: 'http://a http://b http://c http://d' }), env, { fetch: m.fetch })).status).toBe(200);
    expect(m.calls).toHaveLength(0);
    expect((await handle(post({ type: 'Idea', message: '  ' }), env, { fetch: m.fetch })).status).toBe(400);
    expect((await handle(post({ type: 'Other', message: 'x' }), env, { fetch: m.fetch })).status).toBe(400);
    expect((await handle(post({ type: 'Idea', message: 'x', email: 'nope' }), env, { fetch: m.fetch })).status).toBe(400);
    expect((await handle(post({ type: 'Idea', message: 'x'.repeat(4001) }), env, { fetch: m.fetch })).status).toBe(400);
    expect(parse(new URLSearchParams({ type: 'bug', message: 'x', browser: 'a\n  b' })).fb.browser).toBe('a b');
  });

  test('other sites are refused, and a visitor is slowed down after five messages', async () => {
    const m = mailer();
    expect((await handle(post({ type: 'Idea', message: 'x' }, { origin: 'https://evil.example' }), env, { fetch: m.fetch })).status).toBe(403);
    const now = new Date();
    for (let i = 0; i < 5; i++) expect((await handle(post({ type: 'Idea', message: 'x' }, { 'cf-connecting-ip': '192.0.2.1' }), env, { fetch: m.fetch, now })).status).toBe(200);
    expect((await handle(post({ type: 'Idea', message: 'x' }, { 'cf-connecting-ip': '192.0.2.1' }), env, { fetch: m.fetch, now })).status).toBe(429);
    expect((await handle(post({ type: 'Idea', message: 'x' }, { 'cf-connecting-ip': '192.0.2.1' }), env, { fetch: m.fetch, now: new Date(now.getTime() + 11 * 60 * 1000) })).status).toBe(200);
  });

  test('app mail limits and failures reach the app as 429 and 502', async () => {
    expect((await handle(post({ type: 'Idea', message: 'x' }), env, { fetch: mailer(429).fetch })).status).toBe(429);
    expect((await handle(post({ type: 'Idea', message: 'x' }), env, { fetch: mailer(502).fetch })).status).toBe(502);
    expect((await handle(post({ type: 'Idea', message: 'x' }), { ...env, INFARIS_MAIL_KEY: '' }, { fetch: mailer().fetch })).status).toBe(500);
  });
});
