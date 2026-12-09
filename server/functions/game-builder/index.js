/* game-builder: the AI behind "Build with AI" (js/builder/). Public edge function (Deno, no dependencies) on Infaris
   Hosting. The app posts the chat and the current game; this function asks Claude (the Messages API, streamed) to
   write or change the game, applies the result itself and streams progress back to the app as server-sent events.

   Who may build: every request carries the player's Infaris Auth token (an anonymous account of the device or their
   own account, as for online play). The function spends one credit through sk_ai_take on the Data API with that
   token: that checks the token and keeps a daily limit per user, plus a daily limit for everyone together, in the
   database (server/schema.sql). On top of that a small limit per IP and an origin check.

   The tool loop runs here, not in the app: Claude calls write_game or edit_game, the function applies the change to
   the file it got from the app, and answers with a tool result (or the error, so Claude can fix its edit) until Claude
   is done, at most MAX_STEPS times. The app gets the finished file in one 'game' event.

   Events (one JSON object per `data:` line):
     { t: 'quota', left, limit }               credits left today
     { t: 'status', s: 'thinking' }            Claude is thinking
     { t: 'text', d }                          a piece of Claude's reply
     { t: 'tool', name }                       Claude started writing (write_game) or editing (edit_game)
     { t: 'code', n, lines }                   progress while it writes: characters and lines so far
     { t: 'retry', reason }                    a change could not be applied; Claude is fixing it
     { t: 'game', html, title, kind, edits }   the new version of the game
     { t: 'done', stop }                       finished
     { t: 'error', code }                      stopped: limit, busy, refused, too_long, upstream, ...

   Variables:   DATA_URL, DATA_KEY (public, in infaris.toml), ALLOWED_ORIGINS, MODEL (default claude-opus-5-5),
                EFFORT (default high), FALLBACKS ('default' or 'off')
   Secrets:     ANTHROPIC_API_KEY
                set with: infaris-guard hosting functions secrets set game-builder ANTHROPIC_API_KEY --value-stdin */
import { SYSTEM, TOOLS } from './prompt.js';

export const LIMITS = {
  messages: 30,        // chat messages sent along (the app sends the most recent ones)
  text: 4000,          // characters per message
  html: 400 * 1024,    // characters of the game file
  image: 1600 * 1024,  // characters of one base64 image (a resized photo of a sketch)
  body: 2600 * 1024,   // bytes of the whole request
};
const MAX_STEPS = 4;              // tool calls per request (a write, then at most three fixes)
const MAX_TOKENS = 64000;
const DEADLINE_MS = 6 * 60 * 1000; // stop starting new steps after this
const WINDOW_MS = 10 * 60 * 1000, PER_WINDOW = 30;
const seen = new Map(); // ip -> timestamps (per isolate: best effort; sk_ai_take is the real limit)
const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];

/** True when this IP may send another request now (and counts it). */
export function allow(ip, now = Date.now()) {
  const list = (seen.get(ip) || []).filter((t) => now - t < WINDOW_MS);
  if (list.length >= PER_WINDOW) { seen.set(ip, list); return false; }
  list.push(now);
  seen.set(ip, list);
  if (seen.size > 5000) for (const [k, v] of seen) if (!v.some((t) => now - t < WINDOW_MS)) seen.delete(k);
  return true;
}

/** Check the app's request. Returns { ok: true, req } or { ok: false, error }. */
export function parse(body) {
  if (!body || typeof body !== 'object') return { ok: false, error: 'invalid_body' };
  const lang = body.lang === 'nl' ? 'nl' : 'en';
  const html = typeof body.html === 'string' ? body.html : '';
  if (html.length > LIMITS.html) return { ok: false, error: 'game_too_large' };
  const title = typeof body.title === 'string' ? body.title.slice(0, 60) : '';
  if (!Array.isArray(body.messages) || !body.messages.length) return { ok: false, error: 'messages' };
  const messages = [];
  for (const m of body.messages.slice(-LIMITS.messages)) {
    if (!m || (m.role !== 'user' && m.role !== 'assistant')) return { ok: false, error: 'messages' };
    const text = typeof m.text === 'string' ? m.text.trim() : '';
    if (text.length > LIMITS.text) return { ok: false, error: 'message_too_long' };
    let image = null;
    if (m.image && m.role === 'user') {
      if (!IMAGE_TYPES.includes(m.image.type) || typeof m.image.data !== 'string' || !/^[A-Za-z0-9+/=]+$/.test(m.image.data)) return { ok: false, error: 'image' };
      if (m.image.data.length > LIMITS.image) return { ok: false, error: 'image_too_large' };
      image = { type: m.image.type, data: m.image.data };
    }
    if (!text && !image) continue;
    messages.push({ role: m.role, text, image });
  }
  while (messages.length && messages[0].role !== 'user') messages.shift();
  if (!messages.length || messages[messages.length - 1].role !== 'user') return { ok: false, error: 'messages' };
  return { ok: true, req: { lang, html, title, messages } };
}

/** The Messages API conversation: the chat as text, and in the last message the current game and the language.
    Only the newest image is sent (older ones were already turned into a game). */
export function buildMessages(req) {
  const lastImage = req.messages.map((m) => !!m.image).lastIndexOf(true);
  return req.messages.map((m, i) => {
    const last = i === req.messages.length - 1;
    if (m.role === 'assistant') return { role: 'assistant', content: m.text || '…' };
    const content = [];
    if (m.image && i === lastImage) content.push({ type: 'image', source: { type: 'base64', media_type: m.image.type, data: m.image.data } });
    let text = m.text || (m.image ? '(See the picture.)' : '');
    if (m.image && i !== lastImage) text = '[picture] ' + text;
    if (last) {
      const game = req.html ? `<current_game title="${req.title.replace(/["<>]/g, '')}">\n${req.html}\n</current_game>\n\n` : '<current_game>none yet</current_game>\n\n';
      text = `<app_language>${req.lang}</app_language>\n${game}${text}`;
    }
    content.push({ type: 'text', text });
    return { role: 'user', content };
  });
}

/** Apply edit_game edits to the file. All or nothing. Returns { ok: true, html } or { ok: false, error }. */
export function applyEdits(html, edits) {
  if (!Array.isArray(edits) || !edits.length) return { ok: false, error: 'edits must be a non-empty list.' };
  let out = html;
  for (let i = 0; i < edits.length; i++) {
    const e = edits[i];
    if (!e || typeof e.find !== 'string' || typeof e.replace !== 'string' || !e.find) return { ok: false, error: `Edit ${i + 1}: find and replace must be text, and find can't be empty.` };
    let at = out.indexOf(e.find);
    let find = e.find;
    if (at < 0 && out.includes('\r\n')) { find = e.find.replace(/\r?\n/g, '\r\n'); at = out.indexOf(find); }
    if (at < 0) return { ok: false, error: `Edit ${i + 1}: the find text does not occur in the current file${i ? ' (after the edits before it)' : ''}. Copy it exactly, including whitespace. It starts with: ${JSON.stringify(e.find.slice(0, 80))}` };
    if (out.indexOf(find, at + 1) >= 0) return { ok: false, error: `Edit ${i + 1}: the find text occurs more than once. Include more surrounding lines so it is unique. It starts with: ${JSON.stringify(e.find.slice(0, 80))}` };
    out = out.slice(0, at) + e.replace + out.slice(at + find.length);
  }
  return { ok: true, html: out };
}

/** Problems with a game file that would stop it from running in the sandbox, in words for Claude. */
export function checkHtml(html) {
  const problems = [];
  if (typeof html !== 'string' || html.trim().length < 50) return ['The file is empty or far too short.'];
  if (html.length > LIMITS.html) problems.push(`The file is ${Math.round(html.length / 1024)} kB; keep it under ${LIMITS.html / 1024} kB.`);
  if (!/<script[\s>]/i.test(html)) problems.push('There is no <script>: the game needs inline JavaScript.');
  if (!/<\/html>\s*$/i.test(html.trim()) && !/<\/body>/i.test(html)) problems.push('The document looks cut off: it does not end with </body></html>.');
  const ext = html.match(/<(?:script|link|img|audio|video|source|iframe)\b[^>]*\b(?:src|href)\s*=\s*["']?(?:https?:)?\/\/[^"'\s>]+/gi);
  if (ext) problems.push('It loads files from the internet, which the sandbox blocks: ' + ext.slice(0, 3).join(' · ') + '. Draw or inline them instead.');
  if (/@import\s+url\(\s*["']?https?:/i.test(html) || /url\(\s*["']?https?:\/\//i.test(html)) problems.push('The CSS loads a font or image from the internet, which the sandbox blocks. Use system fonts and draw images in code.');
  return problems;
}

/** Spend one credit through the Data API with the player's token. Returns { ok, left, limit } or { ok: false, status, error }. */
export async function takeCredit(env, token, fetcher, quotaOnly = false) {
  if (!env.DATA_URL || !env.DATA_KEY) return { ok: true, left: null, limit: null }; // development without a database
  const res = await fetcher(env.DATA_URL.replace(/\/$/, '') + '/rpc/' + (quotaOnly ? 'sk_ai_quota' : 'sk_ai_take'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: env.DATA_KEY, Authorization: 'Bearer ' + token },
    body: '{}',
  });
  const text = await res.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = null; }
  if (res.ok && data) return { ok: true, left: data.left, limit: data.limit };
  const msg = String((data && (data.message || data.error)) || '');
  if (res.status === 401 || res.status === 403 || /jwt|token|unauthorized/i.test(msg)) return { ok: false, status: 401, error: 'auth' };
  if (/ai busy/i.test(msg)) return { ok: false, status: 429, error: 'busy' };
  if (/ai limit/i.test(msg)) return { ok: false, status: 429, error: 'limit' };
  return { ok: false, status: 502, error: 'quota_failed' };
}

/** Read a server-sent event stream: calls onEvent(type, data) for every event with JSON data. */
export async function readSSE(body, onEvent) {
  const reader = body.getReader();
  const dec = new TextDecoder();
  let buf = '';
  for (;;) {
    const { value, done } = await reader.read();
    if (value) buf += dec.decode(value, { stream: true });
    let cut;
    while ((cut = buf.search(/\r?\n\r?\n/)) >= 0) {
      const chunk = buf.slice(0, cut);
      buf = buf.slice(cut).replace(/^\r?\n\r?\n/, '');
      let type = 'message', data = '';
      for (const line of chunk.split(/\r?\n/)) {
        if (line.startsWith('event:')) type = line.slice(6).trim();
        else if (line.startsWith('data:')) data += line.slice(5).trimStart();
      }
      if (data) { let d = null; try { d = JSON.parse(data); } catch { d = null; } if (d) onEvent(type, d); }
    }
    if (done) return;
  }
}

/** One streamed Messages API call. Forwards progress through emit and returns { content, stop, usage }. */
async function callClaude(env, messages, emit, fetcher, signal) {
  const body = {
    model: env.MODEL || 'claude-opus-5-5',
    max_tokens: MAX_TOKENS,
    stream: true,
    cache_control: { type: 'ephemeral' }, // caches the conversation so far for the next step of the loop
    system: [{ type: 'text', text: SYSTEM, cache_control: { type: 'ephemeral' } }],
    tools: TOOLS,
    tool_choice: { type: 'auto', disable_parallel_tool_use: true },
    thinking: { type: 'adaptive' },
    output_config: { effort: env.EFFORT || 'high' },
    messages,
  };
  const headers = { 'content-type': 'application/json', 'x-api-key': env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01' };
  // on a declined request, retry inside the same call on a model the API picks for that kind of refusal
  if ((env.FALLBACKS || 'default') !== 'off') { body.fallbacks = 'default'; headers['anthropic-beta'] = 'server-side-fallback-2026-07-01'; }
  const res = await fetcher(env.ANTHROPIC_URL || 'https://api.anthropic.com/v1/messages', { method: 'POST', headers, body: JSON.stringify(body), signal });
  if (!res.ok) {
    const text = (await res.text()).slice(0, 300);
    console.error('game-builder: messages api ' + res.status + ' ' + text);
    const err = new Error('upstream'); err.status = res.status; throw err;
  }
  const blocks = [];
  let stop = null, usage = null, json = 0, lines = 0, lastSent = 0, thinking = false;
  await readSSE(res.body, (type, ev) => {
    if (type === 'content_block_start') {
      const b = ev.content_block || {};
      if (b.type === 'text') blocks[ev.index] = { type: 'text', text: '' };
      else if (b.type === 'thinking') { blocks[ev.index] = { type: 'thinking', thinking: '', signature: '' }; if (!thinking) { thinking = true; emit({ t: 'status', s: 'thinking' }); } }
      else if (b.type === 'tool_use') { blocks[ev.index] = { type: 'tool_use', id: b.id, name: b.name, json: '' }; json = 0; lines = 0; emit({ t: 'tool', name: b.name }); }
      else blocks[ev.index] = { raw: b }; // redacted thinking, fallback markers: passed back as they came
    } else if (type === 'content_block_delta') {
      const b = blocks[ev.index], d = ev.delta || {};
      if (!b) return;
      if (d.type === 'text_delta') { b.text += d.text; emit({ t: 'text', d: d.text }); }
      else if (d.type === 'thinking_delta') b.thinking += d.thinking;
      else if (d.type === 'signature_delta') b.signature += d.signature;
      else if (d.type === 'input_json_delta') {
        b.json += d.partial_json;
        json += d.partial_json.length;
        lines += (d.partial_json.match(/\\n/g) || []).length;
        if (json - lastSent > 1200) { lastSent = json; emit({ t: 'code', n: json, lines }); }
      }
    } else if (type === 'message_delta') {
      if (ev.delta && ev.delta.stop_reason) stop = ev.delta.stop_reason;
      if (ev.usage) usage = ev.usage;
    } else if (type === 'error') {
      const err = new Error('upstream'); err.status = ev.error && ev.error.type === 'overloaded_error' ? 529 : 500; throw err;
    }
  });
  const content = blocks.filter(Boolean).map((b) => {
    if (b.raw) return b.raw;
    if (b.type === 'tool_use') { let input = null; try { input = JSON.parse(b.json || '{}'); } catch { input = null; } return { type: 'tool_use', id: b.id, name: b.name, input, rawInput: b.json }; }
    return b;
  });
  return { content, stop, usage };
}

/** Run one tool call against the game. Returns { result (text for Claude), error (bool), game? }. */
export function runTool(block, state) {
  const input = block.input;
  if (!input || typeof input !== 'object') return { error: true, result: JSON.stringify({ INVALID_JSON: String(block.rawInput || '').slice(0, 500) }) };
  if (block.name === 'write_game') {
    if (typeof input.html !== 'string') return { error: true, result: 'html is missing: send the complete HTML document.' };
    const problems = checkHtml(input.html);
    if (problems.length) return { error: true, result: 'Not applied. ' + problems.join(' ') };
    const title = (typeof input.title === 'string' && input.title.trim().slice(0, 40)) || state.title || 'Game';
    return { result: `Saved "${title}" (${input.html.split('\n').length} lines). The player can play it now.`, game: { html: input.html, title, kind: 'write', edits: 0 } };
  }
  if (block.name === 'edit_game') {
    if (!state.html) return { error: true, result: 'There is no game yet: use write_game to write the complete file.' };
    const r = applyEdits(state.html, input.edits);
    if (!r.ok) return { error: true, result: 'Not applied. ' + r.error };
    const problems = checkHtml(r.html);
    if (problems.length) return { error: true, result: 'Not applied, the result would break the game. ' + problems.join(' ') };
    const title = (typeof input.title === 'string' && input.title.trim().slice(0, 40)) || state.title || 'Game';
    return { result: `Applied ${input.edits.length} edit(s). The player can play it now.`, game: { html: r.html, title, kind: 'edit', edits: input.edits.length } };
  }
  return { error: true, result: 'Unknown tool ' + block.name + '. Use write_game or edit_game.' };
}

/** The whole conversation with Claude for one request: steps until Claude is done. */
export async function build(env, req, emit, fetcher, signal, now = () => Date.now()) {
  const started = now();
  const messages = buildMessages(req);
  const state = { html: req.html, title: req.title };
  for (let step = 0; step < MAX_STEPS; step++) {
    const r = await callClaude(env, messages, emit, fetcher, signal);
    if (r.stop === 'refusal') return emit({ t: 'error', code: 'refused' });
    const calls = r.content.filter((b) => b.type === 'tool_use');
    // only what the API sent back may go back (no helper fields)
    messages.push({ role: 'assistant', content: r.content.map((b) => (b.type === 'tool_use' ? { type: 'tool_use', id: b.id, name: b.name, input: b.input || {} } : b)) });
    if (!calls.length) return emit({ t: 'done', stop: r.stop });
    if (r.stop === 'max_tokens') {
      if (step === MAX_STEPS - 1 || now() - started > DEADLINE_MS) return emit({ t: 'error', code: 'too_long' });
      emit({ t: 'retry', reason: 'too_long' });
      messages.push({ role: 'user', content: calls.map((b) => ({ type: 'tool_result', tool_use_id: b.id, is_error: true, content: 'Your output was cut off at the length limit, so nothing was applied. Write a shorter file (under about 1200 lines), or change the current game with small edit_game edits.' })) });
      continue;
    }
    const results = calls.map((b) => {
      const out = runTool(b, state);
      if (out.game) { state.html = out.game.html; state.title = out.game.title; emit({ t: 'game', ...out.game }); }
      else emit({ t: 'retry', reason: b.name });
      return { type: 'tool_result', tool_use_id: b.id, content: out.result, ...(out.error ? { is_error: true } : {}) };
    });
    messages.push({ role: 'user', content: results });
    if (now() - started > DEADLINE_MS) return emit({ t: 'done', stop: 'deadline' });
  }
  return emit({ t: 'done', stop: 'steps' });
}

/** Handle one request. env: the variables above; opts.fetch for tests. */
export async function handle(req, env, opts = {}) {
  const fetcher = opts.fetch || fetch;
  const origin = req.headers.get('origin');
  const allowed = (env.ALLOWED_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean);
  const cors = origin && allowed.includes(origin) ? { 'access-control-allow-origin': origin, vary: 'Origin' } : {};
  const reply = (status, body) => Response.json(body, { status, headers: cors });
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: { ...cors, 'access-control-allow-methods': 'POST', 'access-control-allow-headers': 'authorization, content-type', 'access-control-max-age': '86400' } });
  if (req.method !== 'POST') return reply(405, { error: 'method_not_allowed' });
  if (origin && !cors['access-control-allow-origin']) return reply(403, { error: 'origin_not_allowed' });
  if (!env.ANTHROPIC_API_KEY) return reply(500, { error: 'not_configured' });
  if (Number(req.headers.get('content-length') || 0) > LIMITS.body) return reply(413, { error: 'too_large' });
  const token = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
  if (!token) return reply(401, { error: 'auth' });

  let body;
  try { body = await req.json(); } catch { return reply(400, { error: 'invalid_body' }); }

  // only the credits left today, without building anything
  if (body && body.quota === true) {
    const q = await takeCredit(env, token, fetcher, true).catch(() => ({ ok: false, status: 502, error: 'quota_failed' }));
    return q.ok ? reply(200, { left: q.left, limit: q.limit }) : reply(q.status, { error: q.error });
  }

  const p = parse(body);
  if (!p.ok) return reply(400, { error: p.error });
  const ip = req.headers.get('cf-connecting-ip') || (req.headers.get('x-forwarded-for') || '').split(',')[0].trim() || 'unknown';
  if (!allow(ip)) return reply(429, { error: 'rate_limited' });
  const credit = await takeCredit(env, token, fetcher).catch(() => ({ ok: false, status: 502, error: 'quota_failed' }));
  if (!credit.ok) return reply(credit.status, { error: credit.error });

  const enc = new TextEncoder();
  const abort = new AbortController();
  if (req.signal) req.signal.addEventListener('abort', () => abort.abort());
  let open = true;
  const stream = new ReadableStream({
    async start(ctl) {
      const emit = (ev) => { if (open) try { ctl.enqueue(enc.encode('data: ' + JSON.stringify(ev) + '\n\n')); } catch { open = false; } };
      emit({ t: 'quota', left: credit.left, limit: credit.limit });
      // a comment line every 15 s keeps proxies from closing a quiet connection while Claude thinks
      const ping = setInterval(() => { if (open) try { ctl.enqueue(enc.encode(': ping\n\n')); } catch { open = false; } }, 15000);
      try {
        await build(env, p.req, emit, fetcher, abort.signal);
      } catch (e) {
        if (!abort.signal.aborted) {
          console.error('game-builder', String((e && e.stack) || e).slice(0, 400));
          emit({ t: 'error', code: e && (e.status === 429 || e.status === 529) ? 'busy' : 'upstream' });
        }
      } finally {
        clearInterval(ping);
        open = false;
        try { ctl.close(); } catch { /* already closed */ }
      }
    },
    cancel() { open = false; abort.abort(); },
  });
  return new Response(stream, { status: 200, headers: { ...cors, 'content-type': 'text/event-stream; charset=utf-8', 'cache-control': 'no-cache, no-transform', 'x-accel-buffering': 'no' } });
}

export default {
  fetch(req) {
    const env = typeof Deno !== 'undefined' ? Deno.env.toObject() : {};
    return handle(req, env);
  },
};
