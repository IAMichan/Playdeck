/* The AI models of the game builder, and which one to try next.

   Several providers side by side, so there are almost always credits left: free tiers have small daily limits per
   key, and one key serves every player. A model whose provider says "no" (rate limit, quota, outage) is skipped for a
   while and the next one takes over within the same request.

   MODELS (optional, JSON in infaris.toml) replaces the default list, in order of preference:
     [{ "id": "gemini-flash", "label": "Gemini Flash", "provider": "gemini", "model": "gemini-flash-latest", "free": true,
        "vision": true, "maxTokens": 32000 }, ...]
   vision: the model can look at a photo of a sketch (models with a photo go first when the player did not pick one).
   maxTokens: the longest reply; leave it out to use the provider's own limit.
   options: extra fields for the request body, such as { "reasoning_effort": "low" }.
   A model only counts when its provider's key is set (secrets, names only):
     gemini      GEMINI_API_KEY        Google AI Studio, OpenAI-compatible endpoint
     openrouter  OPENROUTER_API_KEY    openrouter/free picks a free model per request
     cloudflare  CLOUDFLARE_API_TOKEN  Workers AI, plus the variable CLOUDFLARE_ACCOUNT_ID
     groq        GROQ_API_KEY
     anthropic   ANTHROPIC_API_KEY     Claude (paid), with tools and adaptive thinking
   Model names change over time: check them in the provider's model list when a model keeps failing (the logs say
   which one and why). */

export const PROVIDERS = {
  gemini: { kind: 'openai', key: 'GEMINI_API_KEY', url: () => 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions' },
  openrouter: { kind: 'openai', key: 'OPENROUTER_API_KEY', url: () => 'https://openrouter.ai/api/v1/chat/completions',
    headers: { 'HTTP-Referer': 'https://playdeck.infaris.app', 'X-Title': 'Playdeck' } },
  cloudflare: { kind: 'openai', key: 'CLOUDFLARE_API_TOKEN',
    url: (env) => (env.CLOUDFLARE_ACCOUNT_ID ? `https://api.cloudflare.com/client/v4/accounts/${env.CLOUDFLARE_ACCOUNT_ID}/ai/v1/chat/completions` : null) },
  groq: { kind: 'openai', key: 'GROQ_API_KEY', url: () => 'https://api.groq.com/openai/v1/chat/completions' },
  anthropic: { kind: 'anthropic', key: 'ANTHROPIC_API_KEY', url: (env) => env.ANTHROPIC_URL || 'https://api.anthropic.com/v1/messages' },
};

/** Free models first; Claude last, as the paid reserve when its key is set. */
export const DEFAULT_MODELS = [
  { id: 'gemini-flash', label: 'Gemini Flash', provider: 'gemini', model: 'gemini-flash-latest', free: true, vision: true, maxTokens: 32000,
    options: { reasoning_effort: 'low' } }, // it streams nothing while it thinks: long thinking looks like a dead model
  { id: 'openrouter-free', label: 'OpenRouter', provider: 'openrouter', model: 'openrouter/free', free: true, vision: true },
  { id: 'cloudflare', label: 'Cloudflare AI', provider: 'cloudflare', model: '@cf/qwen/qwen2.5-coder-32b-instruct', free: true, maxTokens: 8000 },
  { id: 'groq', label: 'Groq', provider: 'groq', model: 'openai/gpt-oss-120b', free: true, maxTokens: 32000 },
  { id: 'claude', label: 'Claude', provider: 'anthropic', model: 'claude-opus-5-5', free: false, vision: true },
];

const cooling = new Map(); // model id -> until (ms); per isolate, best effort
export const resetCooldowns = () => cooling.clear();

/** The models that can be used: known provider, key (and address) present. */
export function configured(env) {
  let list = DEFAULT_MODELS;
  if (env.MODELS) {
    try { const parsed = JSON.parse(env.MODELS); if (Array.isArray(parsed)) list = parsed; } catch { console.error('game-builder: MODELS is not valid JSON, using the defaults'); }
  }
  return list
    .filter((m) => m && typeof m.id === 'string' && typeof m.model === 'string' && PROVIDERS[m.provider])
    .map((m) => {
      const p = PROVIDERS[m.provider];
      return { ...m, label: m.label || m.id, model: p.kind === 'anthropic' && env.MODEL ? env.MODEL : m.model, kind: p.kind, url: p.url(env), apiKey: env[p.key], headers: p.headers || {} };
    })
    .filter((m) => m.url && m.apiKey);
}

/** The order to try them in: the player's choice first, then the rest; models that are cooling down go last. */
export function order(env, preferred, now = Date.now()) {
  const list = configured(env);
  const first = list.filter((m) => m.id === preferred);
  const rest = list.filter((m) => m.id !== preferred);
  const all = first.concat(rest);
  return all.filter((m) => !(cooling.get(m.id) > now)).concat(all.filter((m) => cooling.get(m.id) > now));
}

/** What the app may show: ids, names and whether they are free. Never keys or addresses. */
export const publicList = (env) => configured(env).map((m) => ({ id: m.id, label: m.label, free: !!m.free }));

/** Skip this model for a while after it failed. */
export function coolDown(id, ms, now = Date.now()) { if (ms > 0) cooling.set(id, now + ms); }

/** How long to skip a model after this error (error.status, error.retryAfter in seconds, error.detail). */
export function coolFor(e) {
  const s = (e && e.status) || 0;
  if (s === 429) {
    if (e.retryAfter > 0) return Math.min(e.retryAfter, 3600) * 1000;
    return /day|daily|quota|exhaust|limit/i.test((e && e.detail) || '') ? 60 * 60 * 1000 : 10 * 60 * 1000;
  }
  if (s === 401 || s === 402 || s === 403 || s === 404) return 60 * 60 * 1000; // key, payment or model problem
  if (s === 400 || s === 413) return 0; // this request (a picture, the length), not the model
  return 60 * 1000; // outage, timeout, broken stream
}
