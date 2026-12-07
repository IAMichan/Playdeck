/* Web Push zonder dependencies, alleen WebCrypto (werkt in Deno, Node 20+ en browsers).
   - VAPID (RFC 8292): een ES256-JWT per pushdienst, ondertekend met de privésleutel van de server.
   - Versleuteling (RFC 8291, aes128gcm): ECDH met de sleutel van het toestel, HKDF, AES-128-GCM.
   sendPush() geeft de HTTP-status van de pushdienst terug; 404 en 410 betekenen: dit toestel bestaat niet meer. */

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

/** VAPID-sleutel uit een JWK ({ kty, crv, d, x, y }). Geeft { privateKey, publicKey (65 bytes, base64url) }. */
export async function importVapid(jwk) {
  const privateKey = await crypto.subtle.importKey('jwk', { kty: 'EC', crv: 'P-256', d: jwk.d, x: jwk.x, y: jwk.y, ext: true }, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const publicKey = b64url(concat(new Uint8Array([4]), unb64url(jwk.x), unb64url(jwk.y)));
  return { privateKey, publicKey };
}

/** Authorization-header voor de pushdienst van endpoint. */
export async function vapidHeader(endpoint, vapid, subject) {
  const aud = new URL(endpoint).origin;
  const header = b64url(enc.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const claims = b64url(enc.encode(JSON.stringify({ aud, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: subject })));
  const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, vapid.privateKey, enc.encode(header + '.' + claims));
  return 'vapid t=' + header + '.' + claims + '.' + b64url(sig) + ', k=' + vapid.publicKey;
}

/** Versleutel payload voor een toestel (p256dh en auth zoals de browser ze geeft, base64url). */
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
  const plain = concat(typeof payload === 'string' ? enc.encode(payload) : payload, new Uint8Array([2])); // 2 = laatste record
  const cipher = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, key, plain));
  const rs = 4096;
  const head = concat(salt, new Uint8Array([(rs >>> 24) & 255, (rs >>> 16) & 255, (rs >>> 8) & 255, rs & 255, asPublic.length]), asPublic);
  return concat(head, cipher);
}

/** Verstuur één melding. sub = { endpoint, p256dh, auth }. Geeft de HTTP-status terug. */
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
