/* Transports for multiplayer. All share the same interface:
     { send(obj), onMessage(fn), onClose(fn), close(), peer }
   - App.net.loopback(): two linked transports on one device (tests)
   - App.net.webrtc:     Nearby. Connects via two QR codes (offer/answer), then
                         directly between the devices over Wi-Fi or hotspot, without internet.
   - App.online.room():  Online (js/core/online.js), same interface via the server. */
(function (App) {
  'use strict';
  const T = App.T;

  function makeTransport(sendRaw) {
    const handlers = [], closers = [];
    let queue = [];
    const t = {
      peer: null,
      send(obj) { sendRaw(JSON.stringify(obj)); },
      onMessage(fn) { handlers.push(fn); const q = queue; queue = []; q.forEach((m) => fn(m)); },
      onClose(fn) { closers.push(fn); },
      _receive(raw) {
        let m; try { m = typeof raw === 'string' ? JSON.parse(raw) : raw; } catch (e) { return; }
        if (!handlers.length) queue.push(m); else handlers.slice().forEach((fn) => fn(m));
      },
      _closed() { closers.forEach((fn) => fn()); },
      close() {},
    };
    return t;
  }

  /* ---------- compact encoding of an SDP for a QR code ----------
     A data channel only needs a few facts from the SDP: the ICE username and password, the DTLS
     fingerprint, the setup role, the mid and the addresses. Version 2 packs just those in bytes and writes
     them in base32 (A-Z, 2-7), which a QR code stores in its compact alphanumeric mode: about a fifth of the
     modules of version 1, so the camera reads it at a glance. The other side rebuilds a full SDP.
     Version 1 (deflated SDP, 'SPKO1:'/'SPKA1:') is still read, and written when version 2 can't hold the SDP. */
  const KEEP = /^(v=|o=|s=|t=|c=|m=|a=(group|msid-semantic|ice-ufrag|ice-pwd|ice-options|fingerprint|setup|mid|sctp-port|max-message-size|candidate))/;
  async function deflate(str) {
    if (!('CompressionStream' in window)) return 'r' + btoa(str);
    const cs = new Blob([str]).stream().pipeThrough(new CompressionStream('deflate-raw'));
    const buf = new Uint8Array(await new Response(cs).arrayBuffer());
    let bin = ''; buf.forEach((b) => (bin += String.fromCharCode(b)));
    return 'z' + btoa(bin);
  }
  async function inflate(code) {
    const kind = code[0], body = code.slice(1);
    if (kind === 'r') return atob(body);
    const bin = Uint8Array.from(atob(body), (c) => c.charCodeAt(0));
    const ds = new Blob([bin]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
    return await new Response(ds).text();
  }

  const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  function b32(bytes) {
    let out = '', bits = 0, val = 0;
    for (const b of bytes) { val = (val << 8) | b; bits += 8; while (bits >= 5) { out += B32[(val >>> (bits - 5)) & 31]; bits -= 5; } }
    if (bits) out += B32[(val << (5 - bits)) & 31];
    return out;
  }
  function unb32(str) {
    const out = []; let bits = 0, val = 0;
    for (const ch of str) {
      const i = B32.indexOf(ch);
      if (i < 0) throw new Error('bad code');
      val = ((val << 5) | i) & 0xffff; bits += 5;
      if (bits >= 8) { out.push((val >>> (bits - 8)) & 255); bits -= 8; }
    }
    return new Uint8Array(out);
  }
  const enc = new TextEncoder(), dec = new TextDecoder();
  const hex = (b) => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
  const SETUP = ['actpass', 'active', 'passive'];
  const TYPES = ['host', 'srflx', 'prflx'];
  const UUID_LOCAL = /^([0-9a-f]{8})-([0-9a-f]{4})-([0-9a-f]{4})-([0-9a-f]{4})-([0-9a-f]{12})\.local$/i;

  /** The facts from an SDP, or null when it doesn't fit version 2 (then version 1 is used). */
  function facts(sdp) {
    const get = (k) => { const m = new RegExp('^a=' + k + ':(.*)$', 'm').exec(sdp); return m ? m[1].trim() : null; };
    const fp = /^a=fingerprint:sha-256 ([0-9A-F:]{95})$/im.exec(sdp);
    const setup = SETUP.indexOf(get('setup'));
    const ufrag = get('ice-ufrag'), pwd = get('ice-pwd'), mid = get('mid');
    if (!fp || setup < 0 || !ufrag || !pwd || mid == null || !/^m=application /m.test(sdp) || /^m=(audio|video) /m.test(sdp)) return null;
    const cands = [], seen = new Set();
    for (const m of sdp.matchAll(/^a=candidate:\S+ 1 udp \d+ (\S+) (\d+) typ (\w+)/gim)) {
      const type = TYPES.indexOf(m[3]);
      if (type < 0 || seen.has(m[1] + ' ' + m[2])) continue;
      seen.add(m[1] + ' ' + m[2]);
      cands.push({ addr: m[1], port: +m[2], type });
    }
    cands.sort((a, b) => a.type - b.type); // local addresses first
    return { ufrag, pwd, mid, setup, fp: fp[1].split(':').map((x) => parseInt(x, 16)), port: +(get('sctp-port') || 5000), cands: cands.slice(0, 4) };
  }
  function addrBytes(a) {
    let m = UUID_LOCAL.exec(a);
    if (m) return [0, ...m.slice(1).join('').match(/../g).map((x) => parseInt(x, 16))];
    if (/^\d+\.\d+\.\d+\.\d+$/.test(a)) return [4, ...a.split('.').map(Number)];
    const raw = enc.encode(a);
    return [15, raw.length, ...raw];
  }
  function packFacts(f, meta) {
    const out = [2];
    const str = (s) => { const b = enc.encode(s); out.push(b.length, ...b); };
    str(f.ufrag); str(f.pwd); str(f.mid);
    out.push(f.setup, ...f.fp, f.port >> 8, f.port & 255, f.cands.length);
    for (const c of f.cands) { const a = addrBytes(c.addr); out.push((c.type << 4) | a[0], ...a.slice(1), c.port >> 8, c.port & 255); }
    out.push(...enc.encode(JSON.stringify(meta || {})));
    return new Uint8Array(out);
  }
  function unpackFacts(bytes) {
    let i = 0;
    const byte = () => { if (i >= bytes.length) throw new Error('short code'); return bytes[i++]; };
    const take = (n) => { if (i + n > bytes.length) throw new Error('short code'); const b = bytes.slice(i, i + n); i += n; return b; };
    const str = () => dec.decode(take(byte()));
    if (byte() !== 2) throw new Error('version');
    const ufrag = str(), pwd = str(), mid = str(), setup = SETUP[byte()];
    const fp = Array.from(take(32), (x) => x.toString(16).padStart(2, '0').toUpperCase()).join(':');
    const port = (byte() << 8) | byte();
    const n = byte(), lines = [];
    for (let k = 0; k < n; k++) {
      const kind = byte(), type = TYPES[kind >> 4], at = kind & 15;
      let addr;
      if (at === 0) { const x = hex(take(16)); addr = `${x.slice(0, 8)}-${x.slice(8, 12)}-${x.slice(12, 16)}-${x.slice(16, 20)}-${x.slice(20)}.local`; }
      else if (at === 4) addr = Array.from(take(4)).join('.');
      else addr = dec.decode(take(byte()));
      const cport = (byte() << 8) | byte();
      const pref = type === 'host' ? 126 : type === 'prflx' ? 110 : 100;
      lines.push(`a=candidate:${k + 1} 1 udp ${pref * 16777216 + (65535 - k) * 256 + 255} ${addr} ${cport} typ ${type}` + (type === 'host' ? '' : ' raddr 0.0.0.0 rport 0'));
    }
    const meta = JSON.parse(dec.decode(bytes.slice(i)) || '{}');
    const sdp = ['v=0', 'o=- ' + Date.now() + ' 2 IN IP4 127.0.0.1', 's=-', 't=0 0', 'a=group:BUNDLE ' + mid,
      'm=application 9 UDP/DTLS/SCTP webrtc-datachannel', 'c=IN IP4 0.0.0.0', ...lines,
      'a=ice-ufrag:' + ufrag, 'a=ice-pwd:' + pwd, 'a=fingerprint:sha-256 ' + fp, 'a=setup:' + setup, 'a=mid:' + mid,
      'a=sctp-port:' + port, 'a=max-message-size:262144'].join('\r\n') + '\r\n';
    return { sdp, meta };
  }

  async function packSignal(type, sdp, meta) {
    const f = facts(sdp);
    if (f) return 'PD' + (type === 'offer' ? 'O' : 'A') + '2:' + b32(packFacts(f, meta));
    const lines = sdp.split(/\r?\n/).filter((l) => KEEP.test(l) && !/ tcp /.test(l)).join('\n');
    return 'SPK' + (type === 'offer' ? 'O' : 'A') + '1:' + (await deflate(JSON.stringify({ s: lines, m: meta || {} })));
  }
  async function unpackSignal(code) {
    code = String(code || '').replace(/\s+/g, '');
    const notOurs = () => new Error(T('This is not a Playdeck code', 'Dit is geen Playdeck-code'));
    const v2 = /^PD([OA])2:([A-Z2-7]+)$/i.exec(code);
    if (v2) {
      let o;
      try { o = unpackFacts(unb32(v2[2].toUpperCase())); } catch (e) { throw notOurs(); }
      return { type: v2[1].toUpperCase() === 'O' ? 'offer' : 'answer', sdp: o.sdp, meta: o.meta };
    }
    const mm = /^SPK([OA])1:(.+)$/.exec(code);
    if (!mm) throw notOurs();
    const o = JSON.parse(await inflate(mm[2]));
    return { type: mm[1] === 'O' ? 'offer' : 'answer', sdp: o.s.split('\n').join('\r\n') + '\r\n', meta: o.m };
  }

  function waitIce(pc, ms) {
    return new Promise((res) => {
      if (pc.iceGatheringState === 'complete') return res();
      const done = () => { pc.removeEventListener('icegatheringstatechange', check); res(); };
      const check = () => pc.iceGatheringState === 'complete' && done();
      pc.addEventListener('icegatheringstatechange', check);
      setTimeout(done, ms || 2500);
    });
  }

  /** Number of network addresses in an SDP. 0 means this device has no network at all
      (airplane mode with Wi-Fi off): then no other device can reach it. */
  const candidates = (sdp) => (String(sdp).match(/^a=candidate:/gm) || []).length;

  function rtcConfig() {
    // Nearby works with local addresses; with internet, a STUN server helps on tricky networks.
    return { iceServers: navigator.onLine ? [{ urls: 'stun:stun.l.google.com:19302' }] : [] };
  }

  function wireChannel(pc, ch) {
    const t = makeTransport((s) => { if (ch.readyState === 'open') ch.send(s); });
    ch.onmessage = (e) => t._receive(e.data);
    ch.onclose = () => t._closed();
    pc.addEventListener('connectionstatechange', () => { if (['failed', 'closed'].includes(pc.connectionState)) t._closed(); });
    t.close = () => { try { ch.close(); pc.close(); } catch (e) {} };
    return t;
  }
  const opened = (ch, ms) => new Promise((res, rej) => {
    if (ch.readyState === 'open') return res();
    ch.addEventListener('open', () => res(), { once: true });
    setTimeout(() => { const e = new Error(T('Connecting took too long. Are both devices on the same Wi-Fi network or hotspot?', 'Verbinden duurde te lang. Zitten beide toestellen op hetzelfde wifi-netwerk of dezelfde hotspot?')); e.timeout = true; rej(e); }, ms || 30000);
  });

  App.net = {
    supported: () => 'RTCPeerConnection' in window,
    loopback() {
      let a, b;
      a = makeTransport((s) => setTimeout(() => b._receive(s), 5));
      b = makeTransport((s) => setTimeout(() => a._receive(s), 5));
      return [a, b];
    },
    webrtc: {
      /** Host: creates the first code. Returns { code, accept(answerCode) → Promise<transport> }. */
      async host(meta) {
        const pc = new RTCPeerConnection(rtcConfig());
        const ch = pc.createDataChannel('playdeck', { ordered: true });
        await pc.setLocalDescription(await pc.createOffer());
        await waitIce(pc);
        const code = await packSignal('offer', pc.localDescription.sdp, meta);
        return {
          code,
          noNetwork: candidates(pc.localDescription.sdp) === 0,
          async accept(answerCode) {
            const sig = await unpackSignal(answerCode);
            if (sig.type !== 'answer') throw new Error(T("Scan the other device's code (the answer), not your own code", 'Scan de code van het andere toestel (het antwoord), niet je eigen code'));
            await pc.setRemoteDescription({ type: 'answer', sdp: sig.sdp });
            await opened(ch);
            const t = wireChannel(pc, ch);
            t.peer = sig.meta;
            return t;
          },
          cancel() { try { pc.close(); } catch (e) {} },
        };
      },
      /** Guest: reads the host's code. Returns { code (answer), meta, ready: Promise<transport> }. */
      async join(offerCode, meta) {
        const sig = await unpackSignal(offerCode);
        if (sig.type !== 'offer') throw new Error(T("This is an answer code; scan the host's code", 'Dit is een antwoordcode; scan de code van de gastheer'));
        const pc = new RTCPeerConnection(rtcConfig());
        const chP = new Promise((res) => (pc.ondatachannel = (e) => res(e.channel)));
        await pc.setRemoteDescription({ type: 'offer', sdp: sig.sdp });
        await pc.setLocalDescription(await pc.createAnswer());
        await waitIce(pc);
        const code = await packSignal('answer', pc.localDescription.sdp, meta);
        const ready = chP.then(async (ch) => { await opened(ch); const t = wireChannel(pc, ch); t.peer = sig.meta; return t; });
        return { code, meta: sig.meta, ready, noNetwork: candidates(pc.localDescription.sdp) === 0, cancel() { try { pc.close(); } catch (e) {} } };
      },
      _pack: packSignal, _unpack: unpackSignal, _candidates: candidates,
    },
    makeTransport,
  };
})(window.App);
