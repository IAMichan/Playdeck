/* Web Push without dependencies, WebCrypto only (works in Deno, Node 20+ and browsers).
   - VAPID (RFC 8292): an ES256 JWT per push service, signed with the server's private key.
   - Encryption (RFC 8291, aes128gcm): ECDH with the device's key, HKDF, AES-128-GCM.
   sendPush() returns the push service's HTTP status; 404 and 410 mean: this device no longer exists. */

const enc = new TextEncoder();

export function b64url(bytes) {
  let s = '';
  for (const b of new Uint8Array(bytes)) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
export function unb64url(str) {
  const s = String(str).replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(s + '='.repeat((4 - (s.length % 4)) % 4));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}
const concat = (...parts) => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
};

async function hkdf(salt, ikm, info, length) {
  const key = await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, key, length * 8));
}

/** VAPID key from a JWK ({ kty, crv, d, x, y }). Returns { privateKey, publicKey (65 bytes, base64url) }. */
export async function importVapid(jwk) {
  const privateKey = await crypto.subtle.importKey('jwk', { kty: 'EC', crv: 'P-256', d: jwk.d, x: jwk.x, y: jwk.y, ext: true }, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const publicKey = b64url(concat(new Uint8Array([4]), unb64url(jwk.x), unb64url(jwk.y)));
  return { privateKey, publicKey };
}

/** Authorization header for the push service of endpoint. */
export async function vapidHeader(endpoint, vapid, subject) {
  const aud = new URL(endpoint).origin;
  const header = b64url(enc.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const claims = b64url(enc.encode(JSON.stringify({ aud, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: subject })));
  const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, vapid.privateKey, enc.encode(header + '.' + claims));
  return 'vapid t=' + header + '.' + claims + '.' + b64url(sig) + ', k=' + vapid.publicKey;
}

/** Encrypt payload for a device (p256dh and auth as the browser provides them, base64url). */
export async function encrypt(payload, p256dh, auth) {
  const uaPublic = unb64url(p256dh), authSecret = unb64url(auth);
  const ua = await crypto.subtle.importKey('raw', uaPublic, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const as = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const asPublic = new Uint8Array(await crypto.subtle.exportKey('raw', as.publicKey));
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: ua }, as.privateKey, 256));
  const ikm = await hkdf(authSecret, shared, concat(enc.encode('WebPush: info\0'), uaPublic, asPublic), 32);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const cek = await hkdf(salt, ikm, enc.encode('Content-Encoding: aes128gcm\0'), 16);
  const nonce = await hkdf(salt, ikm, enc.encode('Content-Encoding: nonce\0'), 12);
  const key = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt']);
  const plain = concat(typeof payload === 'string' ? enc.encode(payload) : payload, new Uint8Array([2])); // 2 = last record
  const cipher = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, key, plain));
  const rs = 4096;
  const head = concat(salt, new Uint8Array([(rs >>> 24) & 255, (rs >>> 16) & 255, (rs >>> 8) & 255, rs & 255, asPublic.length]), asPublic);
  return concat(head, cipher);
}

/** Send one notification. sub = { endpoint, p256dh, auth }. Returns the HTTP status. */
export async function sendPush(sub, payload, vapid, opts = {}) {
  const body = await encrypt(JSON.stringify(payload), sub.p256dh, sub.auth);
  const res = await (opts.fetch || fetch)(sub.endpoint, {
    method: 'POST',
    headers: {
      Authorization: await vapidHeader(sub.endpoint, vapid, opts.subject || 'https://playdeck.infaris.app'),
      'Content-Encoding': 'aes128gcm',
      'Content-Type': 'application/octet-stream',
      TTL: String(opts.ttl || 24 * 3600),
      Urgency: 'normal',
      ...(opts.topic ? { Topic: opts.topic } : {}),
    },
    body,
  });
  return res.status;
}
