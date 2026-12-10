import { test, expect } from '@playwright/test';
import { encrypt, importVapid, vapidHeader, b64url, unb64url } from '../server/functions/turn-push/webpush.js';
import { drain, message } from '../server/functions/turn-push/index.js';

/* The push service (server/functions/turn-push) without a browser: reverse the RFC 8291 encryption
   the way a device does, verify the VAPID signature and send a round with a mocked
   Data API and push service. */

const subtle = globalThis.crypto.subtle;
const enc = new TextEncoder();
async function hkdf(salt, ikm, info, n) {
  const k = await subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, k, n * 8));
}
/** A device: key pair and auth secret, plus decrypting the way the browser does. */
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
      expect(plain[plain.length - 1]).toBe(2); // last record
      return new TextDecoder().decode(plain.slice(0, -1));
    },
  };
}
async function vapidJwk() {
  const k = await subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign']);
  return subtle.exportKey('jwk', k.privateKey);
}

test.describe('push service for turn notifications', () => {
  test('encrypts so a device can read it', async () => {
    const d = await device();
    const body = await encrypt(JSON.stringify({ title: 'Jij bent aan zet', é: '✓' }), d.p256dh, d.auth);
    expect(JSON.parse(await d.decrypt(body))).toEqual({ title: 'Jij bent aan zet', é: '✓' });
  });

  test('VAPID signature is valid and names the push service', async () => {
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

  test('one round: send, forget devices that are gone', async () => {
    const d = await device(), seen = [];
    const fetchFake = async (url, o) => {
      const args = o.body && typeof o.body === 'string' ? JSON.parse(o.body) : null;
      if (url.endsWith('/rpc/sk_push_remind')) { expect(args.p_token).toBe('secret'); seen.push('remind'); return Response.json(1); }
      if (url.endsWith('/rpc/sk_push_groups')) { expect(args.p_token).toBe('secret'); seen.push('groups'); return Response.json(2); }
      if (url.endsWith('/rpc/sk_push_take')) {
        expect(args.p_token).toBe('secret');
        const first = !seen.includes('take'); seen.push('take');
        return Response.json(first ? [
          { id: 1, game_id: 'g1', game: 'chess', kind: 'turn', from: 'Anna', endpoint: 'https://push.example/ok', p256dh: d.p256dh, auth: d.auth },
          { id: 2, game_id: 'g2', game: 'bke', kind: 'end', result: 1, from: 'Bram', endpoint: 'https://push.example/gone', p256dh: d.p256dh, auth: d.auth },
          { id: 3, game_id: null, game: 'daily', kind: 'streak', streak: 12, endpoint: 'https://push.example/ok', p256dh: d.p256dh, auth: d.auth },
          { id: 4, game_id: '6a1f0c2e-0000-4000-8000-000000000001', game: 'group', kind: 'passed', from: 'Sanne', title: 'Familie', num: 420, endpoint: 'https://push.example/ok', p256dh: d.p256dh, auth: d.auth },
          { id: 5, game_id: null, game: 'sudoku', kind: 'plays', title: 'Moeilijke zondag', ref: 'ab12cd3', num: 25, endpoint: 'https://push.example/ok', p256dh: d.p256dh, auth: d.auth },
        ] : []);
      }
      if (url.endsWith('/rpc/sk_push_forget')) { seen.push('forget ' + args.p_endpoint); return new Response(null, { status: 204 }); } // void: empty response, like the Data API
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
      const r = await drain({ DATA_URL: 'https://data.example/rest/v1', DATA_KEY: 'pk', PUSH_TOKEN: 'secret', VAPID_PRIVATE_JWK: JSON.stringify(await vapidJwk()) });
      expect(r).toEqual({ sent: 4, gone: 1, failed: 0, reminders: 1, groups: 2 });
    } finally { globalThis.fetch = realFetch; }
    expect(seen).toContainEqual({ title: 'Your move', body: 'Anna made a move in Chess.', url: '#/turn/g1', tag: 'turn-g1', nl: { title: 'Jij bent aan zet', body: 'Anna heeft gezet in Schaken.' } });
    expect(seen).toContainEqual({ title: 'Keep your streak alive', body: "Your 12-day streak ends at midnight. Today's daily challenge takes just a few minutes.", url: '#/daily', tag: 'streak', nl: { title: 'Houd je reeks vast', body: 'Je reeks van 12 dagen stopt om middernacht. De uitdaging van vandaag kost maar een paar minuten.' } });
    expect(seen).toContain('forget https://push.example/gone');
    expect(seen).toContainEqual({ title: 'Sanne passed you', body: 'Sanne now has 420 XP this week in Familie. One round and you are back in front.', url: '#/group/6a1f0c2e-0000-4000-8000-000000000001', tag: 'passed-6a1f0c2e-0000-4000-8000-000000000001', nl: { title: 'Sanne is je voorbij', body: 'Sanne heeft deze week 420 XP in Familie. Eén potje en je staat weer voor.' } });
    expect(seen).toContainEqual({ title: '25 players!', body: '25 people have played "Moeilijke zondag". Make another one?', url: '#/c/ab12cd3', tag: 'made-ab12cd3', nl: { title: '25 spelers!', body: '25 mensen speelden "Moeilijke zondag". Maak je er nog een?' } });
    expect(seen.indexOf('remind')).toBe(0); // reminders are queued before the queue is emptied
    expect(seen.indexOf('groups')).toBe(1); // then the group news, also before the queue is emptied
  });

  test('notification texts', () => {
    const m = (kind, result) => message({ kind, result, game: 'word-board', game_id: 'x', from: 'Anna' });
    expect(m('challenge').body).toBe('Anna challenges you to Word Board. Anna goes first.');
    expect(m('join').title).toBe('Your move');
    expect(m('resign').title).toBe('You won!');
    expect(m('end', -1).body).toBe('Anna wins Word Board.');
    expect(m('end', 0).title).toBe('Draw');
    expect(message({ kind: 'turn', game: 'onbekend', game_id: 'x' }).body).toBe('Your opponent made a move in a game.');
  });

  test('notification texts for groups and makers', () => {
    const g = { game_id: 'g1', game: 'group', title: 'Klas 6B', from: 'Daan', num: 840 };
    expect(message({ ...g, kind: 'week', result: 0 })).toEqual({ title: 'Daan won the week', body: 'Daan earned the most XP in Klas 6B last week (840). Everyone starts at 0 again.', url: '#/group/g1' });
    expect(message({ ...g, kind: 'week', result: 1 }, 'nl').title).toBe('Jij wint de week!');
    expect(message({ ...g, kind: 'gdaily', num: 3 })).toEqual({ title: 'Your group is playing', body: "3 others in Klas 6B did today's daily challenge. Join in before midnight?", url: '#/daily' });
    expect(message({ kind: 'likes', title: 'Doolhof', ref: 'x1', num: 1 }, 'nl')).toEqual({ title: 'Je eerste hartje!', body: 'Iemand vindt "Doolhof" leuk.', url: '#/c/x1' });
    expect(message({ kind: 'plays', title: 'Doolhof', ref: 'x1', num: 1 }).body).toBe('"Doolhof" was played for the first time.');
  });

  test('notification texts in Dutch', () => {
    const m = (kind, result) => message({ kind, result, game: 'word-board', game_id: 'x', from: 'Anna' }, 'nl');
    expect(m('challenge').body).toBe('Anna daagt je uit voor Woordbord. Anna begint.');
    expect(m('join').title).toBe('Jij bent aan zet');
    expect(m('resign').title).toBe('Gewonnen!');
    expect(m('end', -1).body).toBe('Anna wint Woordbord.');
    expect(m('end', 0).title).toBe('Gelijkspel');
    expect(message({ kind: 'turn', game: 'onbekend', game_id: 'x' }, 'nl').body).toBe('Je tegenstander heeft gezet in een potje.');
  });
});
