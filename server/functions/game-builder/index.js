/* game-builder: the AI behind "Build with AI" (js/builder/). Public edge function (Deno, no dependencies) on Infaris
   Hosting. The app posts the chat and the current game; this function asks an AI model (streamed) to write or change
   the game, applies the result itself and streams progress back to the app as server-sent events.

   Models (models.js): free ones (Gemini, OpenRouter, Cloudflare Workers AI, Groq) through their OpenAI-compatible chat
   API, and Claude through the Messages API. The player may pick one; otherwise, and whenever the pick has no credits
   left or fails, the next model in the list takes over in the same request, before anything is applied.

   Who may build: every request carries the player's Infaris Auth token (an anonymous account of the device or their
   own account, as for online play). The function spends one credit through sk_ai_take on the Data API with that
   token: that checks the token and keeps a daily limit per user, plus a daily limit for everyone together, in the
   database (server/schema.sql). On top of that a small limit per IP and an origin check.

   The loop runs here, not in the app. Claude calls write_game or edit_game; the free models put a fenced HTML file or
   FIND/REPLACE blocks in their reply (prompt.js, SYSTEM_TEXT). The function applies the change to the file it got from
   the app and checks the result (checkHtml: what the sandbox blocks, the kit, JavaScript that doesn't even compile);
   any problem goes back to the model so it can fix its change, at most MAX_STEPS times. The app gets the finished
   file in one 'game' event.

   The game kit (kit.js): games are built on a small tested kit that does the screen, loop, controls, sound and
   screens. The model writes <script src="kit.js"></script>; the app gets the file with the kit put in (expandKit),
   and a game from the app goes to the model with the kit folded back into that tag (collapseKit).

   Events (one JSON object per `data:` line):
     { t: 'quota', left, limit }               credits left today
     { t: 'model', id, label, free }           this model is answering (again after a reset: the next one)
     { t: 'reset' }                            that model failed before applying anything: forget its text
     { t: 'status', s: 'thinking' }            Claude is thinking
     { t: 'text', d }                          a piece of Claude's reply
     { t: 'tool', name }                       Claude started writing (write_game) or editing (edit_game)
     { t: 'code', n, lines }                   progress while it writes: characters and lines so far
     { t: 'retry', reason }                    a change could not be applied; Claude is fixing it
     { t: 'game', html, title, kind, edits }   the new version of the game
     { t: 'done', stop }                       finished
     { t: 'error', code }                      stopped: limit, busy, refused, too_long, upstream, ...

   Before an AI game goes into the gallery the app asks { review: true, html, title, lang, art? } (review.js): one credit,
   an AI reads the code and texts, and only a game that passes gets a ticket for sk_ai_publish. Plain JSON, no stream.

   The icon of a game (icon.js): { icon: true, title, html?, hint?, lang } → one credit, { svg, left, limit }.

   Variables:   DATA_URL, DATA_KEY (public, in infaris.toml), ALLOWED_ORIGINS, MODELS (see models.js),
                CLOUDFLARE_ACCOUNT_ID, MODEL (the Claude model, default claude-opus-5-5), EFFORT (default high),
                FALLBACKS ('default' or 'off')
   Secrets:     at least one of GEMINI_API_KEY, OPENROUTER_API_KEY, CLOUDFLARE_API_TOKEN, GROQ_API_KEY,
                ANTHROPIC_API_KEY; PUBLISH_SECRET for the gallery (the same value as sk_ai_keys 'publish'); set each with:
                infaris-guard hosting functions secrets set game-builder <NAME> --value-stdin */
import { coolDown, coolFor, configured, order, publicList } from './models.js';
import { SYSTEM, SYSTEM_TEXT, TOOLS } from './prompt.js';
import { collapseKit, expandKit, hasKitTag } from './kit.js';
import { makeTicket, review, userOf } from './review.js';
import { cleanSvg, drawIcon, ICON_LIMITS } from './icon.js';

export const LIMITS = {
  messages: 30,        // chat messages sent along (the app sends the most recent ones)
  text: 4000,          // characters per message
  html: 400 * 1024,    // characters of the game file
  image: 1600 * 1024,  // characters of one base64 image (a resized photo of a sketch)
  body: 2600 * 1024,   // bytes of the whole request
};
const MAX_STEPS = 4;              // tool calls per request (a write, then at most three fixes)
const MAX_TOKENS = 64000;
const FIRST_BYTE_MS = 75 * 1000;  // a model that does not answer within this is skipped
const IDLE_MS = 90 * 1000;        // nor one whose stream stays silent this long
const DEADLINE_MS = 3 * 60 * 1000; // stop starting new steps after this (Hosting stops a request after 300 s)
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
  const html = collapseKit(typeof body.html === 'string' ? body.html : '');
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
  const model = typeof body.model === 'string' && /^[\w.-]{1,40}$/.test(body.model) ? body.model : 'auto';
  return { ok: true, req: { lang, html, title, messages, model } };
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
  const local = [...html.matchAll(/<script\b[^>]*\bsrc\s*=\s*["']?([^"'\s>]+)/gi)].map((m) => m[1]).filter((src) => !/(?:^|\/)(?:playdeck-)?kit\.js$/i.test(src) && !/\/\//.test(src));
  if (local.length) problems.push('Only <script src="kit.js"></script> may be loaded; put all other code in the inline <script> instead of ' + local.slice(0, 3).join(', ') + '.');
  // the kit: its tag must come before the code that uses it
  const code = inlineScripts(html);
  const user = code.find((s) => /\bKit\s*\.\s*[A-Za-z]/.test(s.code));
  if (user) {
    const tag = html.search(/<script\b[^>]*\bsrc\s*=\s*["']?(?:\.\/|\/)?(?:playdeck-)?kit\.js/i);
    if (!hasKitTag(html)) problems.push('The game uses Kit but the file has no <script src="kit.js"></script>: put that tag in the <head>.');
    else if (tag > user.start) problems.push('<script src="kit.js"></script> comes after the script that uses Kit: move the tag into the <head>.');
    const games = code.reduce((n, s) => n + (s.code.match(/\bKit\s*\.\s*game\s*\(/g) || []).length, 0);
    if (games > 1) problems.push(`Kit.game is called ${games} times; call it exactly once, with all of the game in it.`);
  }
  problems.push(...scriptErrors(html, code));
  return problems;
}

/** The inline scripts of a page that run as classic JavaScript: { code, start (index in html), line (of the code's
    first line) }. Modules, JSON and templates are left out. */
export function inlineScripts(html) {
  const out = [];
  const re = /<script\b([^>]*)>([\s\S]*?)<\/script[\s/>]/gi;
  let m;
  while ((m = re.exec(html))) {
    const attrs = m[1], code = m[2];
    if (/\bsrc\s*=/i.test(attrs) || !code.trim()) continue;
    const type = (/\btype\s*=\s*["']?([^"'\s>]*)/i.exec(attrs) || [])[1];
    if (type && !CLASSIC_JS.test(type)) continue;
    const start = m.index + m[0].indexOf('>') + 1;
    out.push({ code, start, line: html.slice(0, start).split('\n').length });
  }
  return out;
}

const CLASSIC_JS = /^(?:text|application)\/(?:x-)?(?:javascript|ecmascript)$/i;
const compile = (code) => { try { new Function(code); return null; } catch (e) { return e; } }; // compiles, never runs
const ENDS = ['}', '}}', '}}}', ')', ']', '})', '});', '}})'];
/** What is missing at the end, when a closing bracket makes the code compile (Function wraps the code in a function,
    so V8 says "Unexpected token ')'" for a { that is never closed); null when that is not it. The same in sandbox.html. */
const missingEnd = (code) => ENDS.find((end) => !compile(code + '\n' + end)) || null;

/** JavaScript that doesn't compile, in words for the model with the line in the file. Free models often send a file
    with a missing bracket or a variable declared twice: that never runs, so it goes back to them instead of to the
    player. Runtimes that can't compile code at all (no eval) skip the check. */
export function scriptErrors(html, scripts = inlineScripts(html)) {
  const out = [];
  for (const s of scripts) {
    const err = compile(s.code);
    if (!err) continue;
    if (!(err instanceof SyntaxError)) return [];
    if (out.length >= 3) break;
    const end = missingEnd(s.code);
    if (end || /end of input|end of script|unterminated|missing \} /i.test(err.message)) {
      const msg = end ? `Unexpected end of input (missing ${end})` : err.message;
      out.push(`JavaScript syntax error in the <script> that starts on line ${s.line}: ${msg}. A bracket, brace or string is never closed: check that every { ( [ and quote is closed. Nothing of the game can run like this.`);
      continue;
    }
    // the first line at which the code fails the same way: the line with the mistake
    const lines = s.code.split('\n');
    let lo = 1, hi = lines.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      const e = compile(lines.slice(0, mid).join('\n'));
      if (e && e.message === err.message) hi = mid; else lo = mid + 1;
    }
    out.push(`JavaScript syntax error on line ${s.line + lo - 1}: ${err.message}. That line is: ${JSON.stringify(lines[lo - 1].trim().slice(0, 160))}. Nothing of the game can run like this.`);
  }
  return out;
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

/** An error from a model's provider: status (HTTP, or 504 for a timeout), detail and Retry-After in seconds. */
function failure(status, detail = '', retryAfter = 0) {
  const e = new Error('upstream ' + status);
  e.status = status; e.detail = detail; e.retryAfter = retryAfter;
  return e;
}

/** POST to a model and read its event stream. Gives up when the answer does not start, or the stream stays silent,
    for too long. Throws failure() for an error answer. */
async function stream(fetcher, url, init, signal, onEvent) {
  const ctl = new AbortController();
  let timedOut = false, timer = 0;
  const arm = (ms) => { clearTimeout(timer); timer = setTimeout(() => { timedOut = true; ctl.abort(); }, ms); };
  const stop = () => ctl.abort();
  if (signal) { if (signal.aborted) ctl.abort(); signal.addEventListener('abort', stop); }
  arm(FIRST_BYTE_MS);
  try {
    const res = await fetcher(url, { ...init, signal: ctl.signal });
    if (!res.ok) throw failure(res.status, (await res.text()).slice(0, 400), Number(res.headers.get('retry-after')) || 0);
    arm(IDLE_MS);
    await readSSE(res.body, (type, ev) => { arm(IDLE_MS); onEvent(type, ev); });
  } catch (e) {
    if (timedOut && !(signal && signal.aborted)) throw failure(504, 'timeout');
    throw e;
  } finally {
    clearTimeout(timer);
    if (signal) signal.removeEventListener('abort', stop);
  }
}

/** One streamed Messages API call to Claude. Forwards progress through emit and returns { content, stop, usage }. */
async function callClaude(env, m, messages, emit, fetcher, signal) {
  const body = {
    model: m.model,
    max_tokens: m.maxTokens || MAX_TOKENS,
    stream: true,
    cache_control: { type: 'ephemeral' }, // caches the conversation so far for the next step of the loop
    system: [{ type: 'text', text: SYSTEM, cache_control: { type: 'ephemeral' } }],
    tools: TOOLS,
    tool_choice: { type: 'auto', disable_parallel_tool_use: true },
    thinking: { type: 'adaptive' },
    output_config: { effort: env.EFFORT || 'high' },
    messages,
  };
  const headers = { 'content-type': 'application/json', 'x-api-key': m.apiKey, 'anthropic-version': '2023-06-01' };
  // on a declined request, retry inside the same call on a model the API picks for that kind of refusal
  if ((env.FALLBACKS || 'default') !== 'off') { body.fallbacks = 'default'; headers['anthropic-beta'] = 'server-side-fallback-2026-07-01'; }
  const blocks = [];
  let stop = null, usage = null, json = 0, lines = 0, lastSent = 0, thinking = false;
  await stream(fetcher, m.url, { method: 'POST', headers, body: JSON.stringify(body) }, signal, (type, ev) => {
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
      throw failure(ev.error && ev.error.type === 'overloaded_error' ? 529 : 500, JSON.stringify(ev.error || {}).slice(0, 300));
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

/** Claude with tools: steps until Claude is done. */
async function buildClaude(env, m, req, emit, fetcher, signal, state, started, now) {
  const messages = buildMessages(req);
  for (let step = 0; step < MAX_STEPS; step++) {
    const r = await callClaude(env, m, messages, emit, fetcher, signal);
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

/** The conversation for a model without tools (OpenAI-compatible chat): the same messages, pictures as data URLs.
    A model that cannot see pictures gets a note instead. */
export function textMessages(req, vision) {
  return buildMessages(req).map((msg) => {
    if (typeof msg.content === 'string') return msg;
    const hadImage = msg.content.some((c) => c.type === 'image');
    const parts = [];
    for (const c of msg.content) {
      if (c.type === 'image') { if (vision) parts.push({ type: 'image_url', image_url: { url: `data:${c.source.media_type};base64,${c.source.data}` } }); }
      else parts.push({ type: 'text', text: hadImage && !vision ? '(The player added a picture that you cannot see. If you need it, ask them to describe it.)\n' + c.text : c.text });
    }
    return parts.length === 1 && parts[0].type === 'text' ? { role: msg.role, content: parts[0].text } : { role: msg.role, content: parts };
  });
}

const FENCE = /^\s*```[\w-]*\s*$/;
const FIND = /^\s*<{5,}\s*(?:FIND|SEARCH)\s*$/i;
const DIVIDER = /^\s*={5,}\s*$/;
const REPLACE = /^\s*>{5,}\s*(?:REPLACE)?\s*$/i;

/** Reads a reply of a model without tools while it streams. Text outside the code goes to the app as 'text'; a fenced
    HTML file (or a bare <!doctype html> … </html>) and FIND/REPLACE blocks are collected, with 'tool' and 'code'
    progress like Claude's tools. push(delta) for each piece, end() for the result:
    { text (the whole reply), html (a complete file or null), edits, cut (a block was not finished) }. */
export function replyReader(emit) {
  const out = { text: '', html: null, edits: [], cut: false };
  let mode = 'text', cur = '', shown = 0, block = null, size = 0, lines = 0, lastSent = 0, editing = false, newlines = 2;
  const say = (d) => {
    for (const ch of d) newlines = ch === '\n' ? newlines + 1 : 0;
    const clean = d.replace(/\n{3,}/g, '\n\n');
    if (clean && !(clean === '\n' && newlines > 2)) emit({ t: 'text', d: clean });
  };
  const started = (name) => { size = 0; lines = 0; lastSent = 0; emit({ t: 'tool', name }); };
  const progress = (l) => { size += l.length + 1; lines++; if (size - lastSent > 1200) { lastSent = size; emit({ t: 'code', n: size, lines }); } };
  const findBlock = () => { mode = 'find'; block = { find: [], replace: [] }; if (!editing) { editing = true; started('edit_game'); } };
  const line = (l, last) => {
    if (mode === 'text') {
      if (!shown && FENCE.test(l)) { mode = 'fence'; block = []; return; }
      if (!shown && /^\s*<!doctype html/i.test(l)) { mode = 'raw'; block = [l]; started('write_game'); return; }
      if (!shown && FIND.test(l)) return findBlock();
      return say(l.slice(shown) + (last ? '' : '\n'));
    }
    if (mode === 'fence') {
      if (FENCE.test(l) && !/[\w-]/.test(l)) {
        const inner = block;
        mode = 'text';
        if (inner.some((x) => FIND.test(x))) { for (const x of inner) { line(x, false); shown = 0; } } // blocks inside a fence
        else if (/<!doctype html|<html[\s>]/i.test(inner.join('\n'))) out.html = inner.join('\n');
        return; // other code is not shown
      }
      if (!block.length && !editing && !FIND.test(l)) started('write_game');
      block.push(l); progress(l); return;
    }
    if (mode === 'raw') { block.push(l); progress(l); if (/<\/html>\s*$/i.test(l)) { out.html = block.join('\n'); mode = 'text'; } return; }
    if (mode === 'find') { if (DIVIDER.test(l)) mode = 'replace'; else { block.find.push(l); progress(l); } return; }
    if (REPLACE.test(l)) { out.edits.push({ find: block.find.join('\n'), replace: block.replace.join('\n') }); mode = 'text'; }
    else { block.replace.push(l); progress(l); }
  };
  return {
    push(d) {
      out.text += d;
      cur += d;
      let nl;
      while ((nl = cur.indexOf('\n')) >= 0) { const l = cur.slice(0, nl).replace(/\r$/, ''); cur = cur.slice(nl + 1); line(l, false); shown = 0; }
      // show text at once, but hold back what may become a marker until its line is complete
      if (mode === 'text' && cur.length > shown && !/^\s*(?:[`<].*)?$/.test(cur)) { say(cur.slice(shown)); shown = cur.length; }
    },
    end() {
      if (cur) line(cur.replace(/\r$/, ''), true);
      cur = ''; shown = 0;
      if (mode === 'fence' || mode === 'raw') {
        const h = block.join('\n');
        if (/<\/html>\s*$/i.test(h.trim())) out.html = h; else out.cut = true;
      } else if (mode !== 'text') out.cut = true;
      mode = 'text';
      return out;
    },
  };
}

const entities = { amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'", apos: "'" };

/** Apply what a model without tools sent. Returns { game } or { error (words for the model) }. */
export function applyReply(out, state) {
  let html = state.html, kind = 'edit', title = state.title;
  if (out.html !== null) {
    html = out.html; kind = 'write';
    const t = html.match(/<title[^>]*>([^<]*)<\/title>/i);
    if (t && t[1].trim()) title = t[1].replace(/&(amp|lt|gt|quot|#39|apos);/g, (_, k) => entities[k]).trim().slice(0, 40);
  }
  if (out.edits.length) {
    if (!html) return { error: 'There is no game yet: send the complete file in one ```html block.' };
    const r = applyEdits(html, out.edits);
    if (!r.ok) return { error: r.error.replace(/^Edit (\d+)/, 'Block $1') };
    html = r.html;
  }
  const problems = checkHtml(html);
  if (problems.length) return { error: problems.join(' ') };
  return { game: { html, title: title || 'Game', kind, edits: out.edits.length } };
}

/** A model without tools: its reply holds the code; an error goes back to it as the next message. */
async function buildText(env, m, req, emit, fetcher, signal, state, started, now) {
  const messages = [{ role: 'system', content: SYSTEM_TEXT }, ...textMessages(req, !!m.vision)];
  const headers = { 'content-type': 'application/json', authorization: 'Bearer ' + m.apiKey, ...m.headers };
  for (let step = 0; step < MAX_STEPS; step++) {
    const body = { ...(m.options || {}), model: m.model, stream: true, messages };
    if (m.maxTokens) body.max_tokens = m.maxTokens;
    const reader = replyReader(emit);
    let stop = null, thinking = false;
    await stream(fetcher, m.url, { method: 'POST', headers, body: JSON.stringify(body) }, signal, (_type, ev) => {
      if (ev.error) throw failure(Number(ev.error.code) || 502, JSON.stringify(ev.error).slice(0, 300));
      const c = ev.choices && ev.choices[0];
      if (!c) return;
      const d = c.delta || {};
      if (!thinking && (d.reasoning || d.reasoning_content)) { thinking = true; emit({ t: 'status', s: 'thinking' }); }
      if (typeof d.content === 'string' && d.content) reader.push(d.content);
      if (c.finish_reason) stop = c.finish_reason;
    });
    const out = reader.end();
    if (stop === 'content_filter') return emit({ t: 'error', code: 'refused' });
    if (!out.text.trim()) throw failure(502, 'empty reply');
    messages.push({ role: 'assistant', content: out.text });
    const late = step === MAX_STEPS - 1 || now() - started > DEADLINE_MS;
    if (out.cut || (stop === 'length' && out.html === null && !out.edits.length)) {
      if (late) return emit({ t: 'error', code: 'too_long' });
      emit({ t: 'retry', reason: 'too_long' });
      messages.push({ role: 'user', content: 'Your reply was cut off at the length limit, so nothing was applied. Write a shorter file (under about 1000 lines), or change the current game with small FIND/REPLACE blocks.' });
      continue;
    }
    if (out.html === null && !out.edits.length) return emit({ t: 'done', stop: stop || 'stop' });
    const r = applyReply(out, state);
    if (r.game) {
      state.html = r.game.html; state.title = r.game.title;
      emit({ t: 'game', ...r.game });
      return emit({ t: 'done', stop: stop || 'stop' });
    }
    emit({ t: 'retry', reason: out.edits.length ? 'edit_game' : 'write_game' });
    if (late) return emit({ t: 'done', stop: 'steps' });
    messages.push({ role: 'user', content: `Playdeck could not apply your code, so the player still has the previous version. ${r.error} Send corrected code.` });
  }
  return emit({ t: 'done', stop: 'steps' });
}

/** The whole request: the models in order (the player's pick first) until one answers. A model that fails before a
    game was applied is skipped for a while (models.js) and the next one starts over. */
export async function build(env, req, emit, fetcher, signal, now = () => Date.now()) {
  const started = now();
  let models = order(env, req.model, started);
  const picture = !!req.messages[req.messages.length - 1].image;
  if (picture && !models.some((m) => m.id === req.model)) models = models.filter((m) => m.vision).concat(models.filter((m) => !m.vision));
  if (!models.length) return emit({ t: 'error', code: 'not_configured' });
  const state = { html: req.html, title: req.title, applied: false };
  // the app gets the game with the kit in it; state.html keeps the short tag, as the model wrote it
  const send = (ev) => { if (ev.t === 'game') { state.applied = true; emit({ ...ev, html: expandKit(ev.html) }); } else emit(ev); };
  let last = null;
  for (const m of models) {
    if (last && now() - started > DEADLINE_MS) break;
    emit({ t: 'model', id: m.id, label: m.label, free: !!m.free });
    try {
      return await (m.kind === 'anthropic' ? buildClaude : buildText)(env, m, req, send, fetcher, signal, state, started, now);
    } catch (e) {
      if (signal && signal.aborted) throw e;
      console.error(`game-builder: ${m.id} failed: ${(e && e.status) || ''} ${String((e && (e.detail || e.message)) || e).slice(0, 300)}`);
      coolDown(m.id, coolFor(e), now());
      if (state.applied) return emit({ t: 'done', stop: 'upstream' });
      last = e;
      emit({ t: 'reset' });
    }
  }
  return emit({ t: 'error', code: 'busy' });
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
  if (!configured(env).length) return reply(500, { error: 'not_configured' });
  if (Number(req.headers.get('content-length') || 0) > LIMITS.body) return reply(413, { error: 'too_large' });
  const token = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
  if (!token) return reply(401, { error: 'auth' });

  let body;
  try { body = await req.json(); } catch { return reply(400, { error: 'invalid_body' }); }

  // only the credits left today, without building anything
  if (body && body.quota === true) {
    const q = await takeCredit(env, token, fetcher, true).catch(() => ({ ok: false, status: 502, error: 'quota_failed' }));
    return q.ok ? reply(200, { left: q.left, limit: q.limit, models: publicList(env) }) : reply(q.status, { error: q.error });
  }

  if (body && body.review === true) return reviewRequest(body, env, token, req, reply, fetcher);
  if (body && body.icon === true) return iconRequest(body, env, token, req, reply, fetcher);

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

/** Check the app's review request. Returns { ok: true, req } or { ok: false, error }. */
export function parseReview(body) {
  const html = typeof body.html === 'string' ? body.html : '';
  if (!html) return { ok: false, error: 'invalid_body' };
  if (html.length > LIMITS.html) return { ok: false, error: 'game_too_large' };
  const title = typeof body.title === 'string' ? body.title.replace(/\s+/g, ' ').trim() : '';
  if (title.length < 2 || title.length > 40) return { ok: false, error: 'title' };
  let art = null;
  if (body.art != null) {
    art = galleryArt(body.art);
    if (!art) return { ok: false, error: 'art' };
  }
  return { ok: true, req: { html, title, lang: body.lang === 'nl' ? 'nl' : 'en', art } };
}

/** The icon as it may go into the gallery: an SVG exactly as icon.js rebuilds it, or one emoji; else null. A photo
    never goes (review.js). sk_ai_publish checks the same shape. */
export function galleryArt(art) {
  if (!art || typeof art !== 'object' || typeof art.data !== 'string') return null;
  if (art.type === 'svg') return cleanSvg(art.data) === art.data ? { type: 'svg', data: art.data } : null;
  if (art.type === 'emoji') {
    const v = art.data.trim();
    return v && [...v].length <= 4 && v.length <= 16 && !/^[\w\s]+$/.test(v) && !/[<>"'&\\]/.test(v) ? { type: 'emoji', data: v } : null;
  }
  return null;
}

/** { review: true }: the content check before publishing. A file that could not run in the sandbox fails before any
    credit is spent; otherwise one credit, the AI's verdict, and a ticket when it passes. */
async function reviewRequest(body, env, token, req, reply, fetcher) {
  if (!env.PUBLISH_SECRET || env.PUBLISH_SECRET.length < 32) return reply(500, { error: 'not_configured' });
  const p = parseReview(body);
  if (!p.ok) return reply(400, { error: p.error });
  const uid = userOf(token);
  if (!uid) return reply(401, { error: 'auth' });
  // the check and the model see the game with the kit as its short tag (kit.js): the kit is ours, and 50 kB of it
  // would read to checkHtml as a second game and cost the model tokens. The ticket is for the file as it is published.
  const game = { ...p.req, html: collapseKit(p.req.html) };
  const problems = checkHtml(game.html);
  if (problems.length) return reply(200, { ok: false, problems: [{ kind: 'technical', text: '' }] });
  const ip = req.headers.get('cf-connecting-ip') || (req.headers.get('x-forwarded-for') || '').split(',')[0].trim() || 'unknown';
  if (!allow(ip)) return reply(429, { error: 'rate_limited' });
  const credit = await takeCredit(env, token, fetcher).catch(() => ({ ok: false, status: 502, error: 'quota_failed' }));
  if (!credit.ok) return reply(credit.status, { error: credit.error });
  const quota = { left: credit.left, limit: credit.limit };
  let v = null;
  try { v = await review(env, game, fetcher, req.signal); } catch (e) { console.error('game-builder review', String((e && e.stack) || e).slice(0, 300)); }
  if (!v) return reply(503, { error: 'busy', ...quota });
  if (!v.ok) return reply(200, { ok: false, problems: v.problems, ...quota });
  return reply(200, { ok: true, ticket: await makeTicket(env.PUBLISH_SECRET, p.req.html, uid, Date.now(), p.req.art), ...quota });
}

/** Check the app's icon request. Returns { ok: true, req } or { ok: false, error }. The game is optional: only its
    start goes to the model (with the kit folded back), enough to see what the game is about. */
export function parseIcon(body) {
  const title = typeof body.title === 'string' ? body.title.replace(/\s+/g, ' ').trim() : '';
  if (!title || title.length > 60) return { ok: false, error: 'title' };
  const hint = typeof body.hint === 'string' ? body.hint.replace(/\s+/g, ' ').trim() : '';
  if (hint.length > ICON_LIMITS.hint) return { ok: false, error: 'message_too_long' };
  const html = typeof body.html === 'string' ? body.html : '';
  if (html.length > LIMITS.html) return { ok: false, error: 'game_too_large' };
  return { ok: true, req: { title, hint, code: collapseKit(html).slice(0, ICON_LIMITS.code), lang: body.lang === 'nl' ? 'nl' : 'en' } };
}

/** { icon: true }: draw the game's icon. One credit; { svg } or busy when no model could. */
async function iconRequest(body, env, token, req, reply, fetcher) {
  const p = parseIcon(body);
  if (!p.ok) return reply(400, { error: p.error });
  const ip = req.headers.get('cf-connecting-ip') || (req.headers.get('x-forwarded-for') || '').split(',')[0].trim() || 'unknown';
  if (!allow(ip)) return reply(429, { error: 'rate_limited' });
  const credit = await takeCredit(env, token, fetcher).catch(() => ({ ok: false, status: 502, error: 'quota_failed' }));
  if (!credit.ok) return reply(credit.status, { error: credit.error });
  const quota = { left: credit.left, limit: credit.limit };
  let v = null;
  try { v = await drawIcon(env, p.req, fetcher, req.signal); } catch (e) { console.error('game-builder icon', String((e && e.stack) || e).slice(0, 300)); }
  if (!v) return reply(503, { error: 'busy', ...quota });
  return reply(200, { svg: v.svg, ...quota });
}

export default {
  fetch(req) {
    const env = typeof Deno !== 'undefined' ? Deno.env.toObject() : {};
    return handle(req, env);
  },
};
