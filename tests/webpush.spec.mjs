import { test, expect } from '@playwright/test';
import { encrypt, importVapid, vapidHeader, b64url, unb64url } from '../server/functions/beurtpush/webpush.js';
import { drain, message } from '../server/functions/beurtpush/index.js';

/* De pushdienst (server/functions/beurtpush) zonder browser: versleuteling volgens RFC 8291 terugrekenen
   zoals een toestel dat doet, de VAPID-handtekening controleren en een ronde versturen met een nagebootste
   Data API en pushdienst. */

const subtle = globalThis.crypto.subtle;
const enc = new TextEncoder();
async function hkdf(salt, ikm, info, n) {
  const k = await subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, k, n * 8));
}
/** Een toestel: sleutelpaar en auth-geheim, plus ontsleutelen zoals de browser het doet. */
async function device() {
  const kp = await subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const pub = new Uint8Array(await subtle.exportKey('raw', kp.publicKey));
  const auth = globalThis.crypto.getRandomValues(new Uint8Array(16));
  return {
    p256dh: b64url(pub), auth: b64url(auth),
    async decrypt(body) {
      const salt = body.slice(0, 16), idlen = body[20], asPub = body.slice(21, 21 + idlen), cipher = body.slice(21 + idlen);
      const as = await subtle.importKey('raw', asPub, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
      const shared = new Uint8Array(await subtle.deriveBits({ name: 'ECDH', public: as }, kp.privateKey, 256));
      const info = new Uint8Array([...enc.encode('WebPush: info\0'), ...pub, ...asPub]);
      const ikm = await hkdf(auth, shared, info, 32);
      const key = await subtle.importKey('raw', await hkdf(salt, ikm, enc.encode('Content-Encoding: aes128gcm\0'), 16), 'AES-GCM', false, ['decrypt']);
      const plain = new Uint8Array(await subtle.decrypt({ name: 'AES-GCM', iv: await hkdf(salt, ikm, enc.encode('Content-Encoding: nonce\0'), 12) }, key, cipher));
      expect(plain[plain.length - 1]).toBe(2); // laatste record
      return new TextDecoder().decode(plain.slice(0, -1));
    },
  };
}
async function vapidJwk() {
  const k = await subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign']);
  return subtle.exportKey('jwk', k.privateKey);
}

test.describe('pushdienst voor beurtmeldingen', () => {
  test('versleutelt zoals een toestel het kan lezen', async () => {
    const d = await device();
    const body = await encrypt(JSON.stringify({ title: 'Jij bent aan zet', é: '✓' }), d.p256dh, d.auth);
    expect(JSON.parse(await d.decrypt(body))).toEqual({ title: 'Jij bent aan zet', é: '✓' });
  });

  test('VAPID-handtekening klopt en noemt de pushdienst', async () => {
    const v = await importVapid(await vapidJwk());
    const hdr = await vapidHeader('https://web.push.apple.com/abc', v, 'https://playdeck.infaris.app');
    const [, jwt, k] = /^vapid t=([^,]+), k=(.+)$/.exec(hdr);
    const [h, c, s] = jwt.split('.');
    const pub = await subtle.importKey('raw', unb64url(k), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
    expect(await subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, pub, unb64url(s), enc.encode(h + '.' + c))).toBe(true);
    const claims = JSON.parse(new TextDecoder().decode(unb64url(c)));
    expect(claims.aud).toBe('https://web.push.apple.com');
    expect(claims.exp * 1000 - Date.now()).toBeLessThanOrEqual(24 * 3600 * 1000);
  });

  test('een ronde: versturen, verdwenen toestellen vergeten', async () => {
    const d = await device(), seen = [];
    const fetchFake = async (url, o) => {
      const args = o.body && typeof o.body === 'string' ? JSON.parse(o.body) : null;
      if (url.endsWith('/rpc/sk_push_take')) {
        expect(args.p_token).toBe('geheim');
        const first = !seen.includes('take'); seen.push('take');
        return Response.json(first ? [
          { id: 1, game_id: 'g1', game: 'schaken', kind: 'turn', from: 'Anna', endpoint: 'https://push.example/ok', p256dh: d.p256dh, auth: d.auth },
          { id: 2, game_id: 'g2', game: 'bke', kind: 'end', result: 1, from: 'Bram', endpoint: 'https://push.example/weg', p256dh: d.p256dh, auth: d.auth },
        ] : []);
      }
      if (url.endsWith('/rpc/sk_push_forget')) { seen.push('forget ' + args.p_endpoint); return new Response(null, { status: 204 }); } // void: leeg antwoord, zoals de Data API
      if (url.endsWith('/ok')) {
        expect(o.headers['Content-Encoding']).toBe('aes128gcm');
        seen.push(JSON.parse(await d.decrypt(o.body)));
        return new Response('', { status: 201 });
      }
      return new Response('', { status: 410 });
    };
    const realFetch = globalThis.fetch;
    globalThis.fetch = fetchFake;
    try {
      const r = await drain({ DATA_URL: 'https://data.example/rest/v1', DATA_KEY: 'pk', PUSH_TOKEN: 'geheim', VAPID_PRIVATE_JWK: JSON.stringify(await vapidJwk()) });
      expect(r).toEqual({ sent: 1, gone: 1, failed: 0 });
    } finally { globalThis.fetch = realFetch; }
    expect(seen).toContainEqual({ title: 'Jij bent aan zet', body: 'Anna heeft gezet in Schaken.', url: '#/beurt/g1', tag: 'beurt-g1' });
    expect(seen).toContain('forget https://push.example/weg');
  });

  test('teksten van de meldingen', () => {
    const m = (kind, result) => message({ kind, result, game: 'woordbord', game_id: 'x', from: 'Anna' });
    expect(m('challenge').body).toBe('Anna daagt je uit voor Woordbord. Anna begint.');
    expect(m('join').title).toBe('Jij bent aan zet');
    expect(m('resign').title).toBe('Gewonnen!');
    expect(m('end', -1).body).toBe('Anna wint Woordbord.');
    expect(m('end', 0).title).toBe('Gelijkspel');
    expect(message({ kind: 'turn', game: 'onbekend', game_id: 'x' }).body).toBe('Je tegenstander heeft gezet in een potje.');
  });
});
