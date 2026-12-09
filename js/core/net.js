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
    const handlers = [], closers = [], statuses = [], socials = [];
    let queue = [], closed = false, status = 'ok';
    const t = {
      peer: null,
      get closed() { return closed; },
      get status() { return status; },
      send(obj) { if (!closed) sendRaw(JSON.stringify(obj)); },
      /** Reactions (js/core/social.js) travel beside the game's messages: the game never sees them. */
      sendSocial(d) { if (!closed) sendRaw(JSON.stringify({ _sx: 1, d })); },
      onSocial(fn) {
        socials.push(fn);
        return () => { const i = socials.indexOf(fn); if (i >= 0) socials.splice(i, 1); };
      },
      onMessage(fn) {
        handlers.push(fn);
        const q = queue; queue = [];
        q.forEach((m) => fn(m));
        return () => { const i = handlers.indexOf(fn); if (i >= 0) handlers.splice(i, 1); };
      },
      onClose(fn) {
        if (closed) { fn(); return () => {}; }
        closers.push(fn);
        return () => { const i = closers.indexOf(fn); if (i >= 0) closers.splice(i, 1); };
      },
      onStatus(fn) {
        statuses.push(fn);
        return () => { const i = statuses.indexOf(fn); if (i >= 0) statuses.splice(i, 1); };
      },
      _status(next) {
        if (next === status) return;
        status = next;
        statuses.slice().forEach((fn) => fn(next));
      },
      _receive(raw) {
        if (closed) return;
        let m; try { m = typeof raw === 'string' ? JSON.parse(raw) : raw; } catch (e) { return; }
        if (m && m._sx) { socials.slice().forEach((fn) => fn(m.d)); return; }
        if (!handlers.length) queue.push(m); else handlers.slice().forEach((fn) => fn(m));
      },
      _closed() {
        if (closed) return;
        closed = true;
        t._status('closed');
        closers.slice().forEach((fn) => fn());
      },
      close() { t._closed(); },
    };
    return t;
  }

  /* ---------- compact encoding of an SDP for a QR code ----------
     v2 (current): only what a data channel needs (ICE credentials, DTLS fingerprint, UDP candidates),
     packed as bytes and written in Base45 so the QR code can use the denser alphanumeric mode.
     That gives a QR code of about half the width of v1, which cameras pick up much faster.
     v1 (deflated SDP text in base64) is still read, for devices that haven't updated yet. */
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

  // Base45 (RFC 9285): every character is valid in a QR code's alphanumeric mode.
  const B45 = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ $%*+-./:';
  function b45enc(bytes) {
    let s = '';
    for (let i = 0; i < bytes.length; i += 2) {
      if (i + 1 < bytes.length) {
        const x = bytes[i] * 256 + bytes[i + 1];
        s += B45[x % 45] + B45[Math.floor(x / 45) % 45] + B45[Math.floor(x / 2025)];
      } else { const x = bytes[i]; s += B45[x % 45] + B45[Math.floor(x / 45)]; }
    }
    return s;
  }
  function b45dec(s) {
    const out = [];
    for (let i = 0; i < s.length; i += 3) {
      const ch = s.slice(i, i + 3).split('').map((c) => { const v = B45.indexOf(c); if (v < 0) throw new Error('b45'); return v; });
      if (ch.length === 3) { const x = ch[0] + ch[1] * 45 + ch[2] * 2025; if (x > 65535) throw new Error('b45'); out.push(x >> 8, x & 255); }
      else if (ch.length === 2) { const x = ch[0] + ch[1] * 45; if (x > 255) throw new Error('b45'); out.push(x); }
      else throw new Error('b45');
    }
    return new Uint8Array(out);
  }

  const enc = new TextEncoder(), dec = new TextDecoder();
  const SETUP = ['actpass', 'active', 'passive', 'holdconn'];
  const TYPES = ['host', 'srflx', 'prflx', 'relay'];
  const HASHES = ['sha-256', 'sha-384', 'sha-512', 'sha-1', 'sha-224', 'md5'];
  const MDNS = /^([0-9a-f]{8})-([0-9a-f]{4})-([0-9a-f]{4})-([0-9a-f]{4})-([0-9a-f]{12})\.local$/i;
  const IP4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/;

  function ip6bytes(a) {
    const parts = a.split('::');
    if (parts.length > 2) return null;
    const head = parts[0] ? parts[0].split(':') : [], tail = parts.length === 2 && parts[1] ? parts[1].split(':') : [];
    const fill = 8 - head.length - tail.length;
    if (fill < 0 || (parts.length === 1 && fill !== 0)) return null;
    const groups = head.concat(Array(parts.length === 2 ? fill : 0).fill('0'), tail);
    if (groups.length !== 8 || groups.some((g) => !/^[0-9a-f]{1,4}$/i.test(g))) return null;
    const b = []; groups.forEach((g) => { const v = parseInt(g, 16); b.push(v >> 8, v & 255); });
    return b;
  }

  function writer() {
    const b = [];
    return {
      b,
      u8(v) { b.push(v & 255); },
      u16(v) { b.push((v >> 8) & 255, v & 255); },
      u32(v) { b.push((v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255); },
      uv(v) { do { let x = v % 128; v = Math.floor(v / 128); if (v) x |= 128; b.push(x); } while (v); },
      raw(arr) { for (const x of arr) b.push(x); },
      str(s) { const e = enc.encode(s); this.uv(e.length); this.raw(e); },
    };
  }
  function reader(bytes) {
    let i = 0;
    const need = (n) => { if (i + n > bytes.length) throw new Error('short'); };
    return {
      u8() { need(1); return bytes[i++]; },
      u16() { need(2); const v = bytes[i] * 256 + bytes[i + 1]; i += 2; return v; },
      u32() { need(4); const v = ((bytes[i] << 24) >>> 0) + (bytes[i + 1] << 16) + (bytes[i + 2] << 8) + bytes[i + 3]; i += 4; return v; },
      uv() { let v = 0, m = 1, x; do { x = this.u8(); v += (x & 127) * m; m *= 128; } while (x & 128); return v; },
      raw(n) { need(n); const r = bytes.slice(i, i + n); i += n; return r; },
      str() { return dec.decode(this.raw(this.uv())); },
    };
  }
  const hex = (arr) => Array.from(arr, (x) => x.toString(16).padStart(2, '0')).join('');

  /** SDP (+meta) → bytes. Returns null if the SDP has something this format can't describe. */
  function sdpToBytes(sdp, meta) {
    const L = sdp.split(/\r?\n/);
    const get = (k) => { const l = L.find((x) => x.startsWith('a=' + k + ':')); return l ? l.slice(k.length + 3).trim() : null; };
    const ufrag = get('ice-ufrag'), pwd = get('ice-pwd'), fp = get('fingerprint'), setup = get('setup'), mid = get('mid');
    const mline = L.find((x) => x.startsWith('m='));
    if (!ufrag || !pwd || !fp || !setup || mid == null || !mline || !/ UDP\/DTLS\/SCTP webrtc-datachannel$/.test(mline)) return null;
    const [algo, val] = fp.split(/\s+/);
    const h = HASHES.indexOf(algo.toLowerCase()), si = SETUP.indexOf(setup);
    if (h < 0 || si < 0 || !/^[0-9a-f]{2}(:[0-9a-f]{2})*$/i.test(val)) return null;
    const w = writer();
    w.u8(si); w.str(mid); w.str(ufrag); w.str(pwd);
    w.u8(h); const fb = val.split(':').map((x) => parseInt(x, 16)); w.uv(fb.length); w.raw(fb);
    w.uv(+get('sctp-port') || 5000); w.uv(+get('max-message-size') || 0);
    const cands = [];
    // Chrome sometimes labels a pooled candidate with component 0 instead of 1; both are the data channel address
    L.forEach((l) => {
      const m = /^a=candidate:\S+ [01] udp (\d+) (\S+) (\d+) typ (\w+)/i.exec(l);
      if (m && TYPES.includes(m[4]) && !cands.some((c) => c[1] === m[2] && c[2] === m[3])) cands.push(m.slice(1));
    });
    w.uv(cands.length);
    cands.forEach(([prio, addr, port, typ]) => {
      let kind, body, mm;
      if ((mm = MDNS.exec(addr))) { kind = 0; body = mm.slice(1).join('').match(/../g).map((x) => parseInt(x, 16)); }
      else if ((mm = IP4.exec(addr)) && mm.slice(1).every((x) => +x < 256)) { kind = 1; body = mm.slice(1).map(Number); }
      else if (addr.includes(':') && (body = ip6bytes(addr))) kind = 2;
      else { kind = 3; body = null; }
      w.u8(TYPES.indexOf(typ) * 4 + kind); w.u32(+prio >>> 0); w.u16(+port);
      if (body) w.raw(body); else w.str(addr);
    });
    w.str(JSON.stringify(meta || {}));
    return new Uint8Array(w.b);
  }

  function bytesToSdp(bytes) {
    const r = reader(bytes);
    const setup = SETUP[r.u8()], mid = r.str(), ufrag = r.str(), pwd = r.str();
    const algo = HASHES[r.u8()], fp = Array.from(r.raw(r.uv()), (x) => x.toString(16).toUpperCase().padStart(2, '0')).join(':');
    const sctp = r.uv(), maxMsg = r.uv();
    if (!setup || !algo) throw new Error('bad');
    const n = r.uv(), cands = [];
    for (let k = 0; k < n; k++) {
      const f = r.u8(), typ = TYPES[f >> 2], kind = f & 3, prio = r.u32(), port = r.u16();
      let addr;
      if (kind === 0) { const x = hex(r.raw(16)); addr = `${x.slice(0, 8)}-${x.slice(8, 12)}-${x.slice(12, 16)}-${x.slice(16, 20)}-${x.slice(20)}.local`; }
      else if (kind === 1) addr = Array.from(r.raw(4)).join('.');
      else if (kind === 2) addr = hex(r.raw(16)).match(/.{4}/g).join(':');
      else addr = r.str();
      cands.push(`a=candidate:${k + 1} 1 udp ${prio} ${addr} ${port} typ ${typ}` + (typ === 'host' ? '' : ' raddr 0.0.0.0 rport 0'));
    }
    const meta = JSON.parse(r.str() || '{}');
    const sdp = ['v=0', `o=- ${Date.now()}${Math.floor(Math.random() * 1e6)} 2 IN IP4 127.0.0.1`, 's=-', 't=0 0', 'a=group:BUNDLE ' + mid,
      'm=application 9 UDP/DTLS/SCTP webrtc-datachannel', 'c=IN IP4 0.0.0.0', ...cands,
      'a=ice-ufrag:' + ufrag, 'a=ice-pwd:' + pwd, `a=fingerprint:${algo} ${fp}`, 'a=setup:' + setup, 'a=mid:' + mid,
      'a=sctp-port:' + sctp, ...(maxMsg ? ['a=max-message-size:' + maxMsg] : [])].join('\r\n') + '\r\n';
    return { sdp, meta };
  }

  async function packSignal(type, sdp, meta) {
    const t = type === 'offer' ? 'O' : 'A';
    const bytes = sdpToBytes(sdp, meta);
    // the final '.' keeps a trailing space (valid Base45) safe from trimming when the code is pasted
    if (bytes) return 'SPK' + t + '2:' + b45enc(bytes) + '.';
    const lines = sdp.split(/\r?\n/).filter((l) => KEEP.test(l) && !/ tcp /i.test(l)).join('\n');
    return 'SPK' + t + '1:' + (await deflate(JSON.stringify({ s: lines, m: meta || {} })));
  }
  async function unpackSignal(code) {
    code = String(code || '').trim();
    const mm = /^SPK([OA])([12]):([\s\S]+)$/.exec(code);
    if (!mm) throw new Error(T('This is not a Playdeck code', 'Dit is geen Playdeck-code'));
    const type = mm[1] === 'O' ? 'offer' : 'answer';
    try {
      if (mm[2] === '2') return Object.assign({ type }, bytesToSdp(b45dec(mm[3].slice(0, -1))));
      const o = JSON.parse(await inflate(mm[3]));
      return { type, sdp: o.s.split('\n').join('\r\n') + '\r\n', meta: o.m };
    } catch (e) {
      throw new Error(T("This code is incomplete or damaged. Scan it again.", 'Deze code is onvolledig of beschadigd. Scan hem opnieuw.'));
    }
  }

  /* Waits until the candidates worth putting in the code are there, instead of until gathering is fully
     complete: that can take seconds when the device thinks it is online but the STUN server can't be
     reached (a hotspot without data, Wi-Fi without internet). Nearby needs the local (host) addresses;
     a public (srflx) one only gets a short extra moment. */
  function waitIce(pc) {
    return new Promise((res) => {
      if (pc.iceGatheringState === 'complete') return res();
      let host = false, srflx = false, timer = null, finished = false;
      const done = () => {
        if (finished) return;
        finished = true;
        clearTimeout(timer); clearTimeout(cap);
        pc.removeEventListener('icecandidate', onCand); pc.removeEventListener('icegatheringstatechange', onState);
        res();
      };
      const sdpHas = (re) => re.test((pc.localDescription && pc.localDescription.sdp) || '');
      const onState = () => pc.iceGatheringState === 'complete' && done();
      const onCand = (e) => {
        if (!e.candidate) return done();
        // sdpToBytes packs UDP candidates only, so ignore TCP candidates when deciding readiness
        const typ = /\s[01]\s+udp\s.*?\styp\s+(\w+)/i.exec(e.candidate.candidate);
        if (!typ) return;
        if (typ[1] === 'srflx') {
          srflx = true;
          if (host) return done();
        }
        if (typ[1] === 'host' && !host) {
          host = true;
          if (srflx) return done();
          // a moment for the other network interfaces, a bit longer when a STUN server may still answer
          clearTimeout(timer);
          timer = setTimeout(done, navigator.onLine ? 400 : 250);
        }
      };
      pc.addEventListener('icecandidate', onCand);
      pc.addEventListener('icegatheringstatechange', onState);
      // candidates that arrived before we started listening (pre-gathered via the candidate pool)
      if (sdpHas(/^a=candidate:\S+\s+[01]\s+udp\s.*?\styp\s+srflx/im)) srflx = true;
      if (sdpHas(/^a=candidate:\S+\s+[01]\s+udp\s.*?\styp\s+host/im)) onCand({ candidate: { candidate: ' 1 udp 0 0 0 typ host' } });
      const cap = setTimeout(done, 4500); // nothing usable yet: don't wait forever
    });
  }

  /** Number of UDP network addresses in an SDP. 0 means this device has no usable local network
      (airplane mode with Wi-Fi off): then no other device can reach it. */
  const candidates = (sdp) => (String(sdp).match(/^a=candidate:\S+\s+[01]\s+udp\s/gim) || []).length;

  function rtcConfig() {
    // Nearby works with local addresses; with internet, a STUN server helps on tricky networks.
    // The candidate pool starts gathering addresses as soon as the connection object exists.
    return { iceServers: navigator.onLine ? [{ urls: 'stun:stun.l.google.com:19302' }] : [], iceCandidatePoolSize: 1 };
  }

  // A guest's connection object, made while the camera is still scanning, so its addresses are ready.
  let warmPc = null;
  function takePc() {
    const pc = warmPc && warmPc.signalingState === 'stable' && warmPc.connectionState === 'new' && warmPc._online === navigator.onLine && Date.now() - warmPc._t < 60000 ? warmPc : null;
    if (warmPc && !pc) { try { warmPc.close(); } catch (e) {} }
    warmPc = null;
    return pc || new RTCPeerConnection(rtcConfig());
  }

  function wireChannel(pc, ch) {
    const outbox = [];
    let grace = null;
    const sendNow = (s) => {
      if (ch.readyState === 'connecting') { outbox.push(s); return; }
      if (ch.readyState === 'open') { try { ch.send(s); } catch (e) {} }
    };
    const t = makeTransport(sendNow);
    const flush = () => { while (outbox.length && ch.readyState === 'open') { try { ch.send(outbox.shift()); } catch (e) { break; } } };
    const onOpen = () => { clearTimeout(grace); t._status('ok'); flush(); };
    const onState = () => {
      const cs = pc.connectionState, ice = pc.iceConnectionState;
      if (cs === 'failed' || cs === 'closed' || ice === 'failed' || ice === 'closed') {
        clearTimeout(grace);
        t._closed();
      } else if (cs === 'disconnected' || ice === 'disconnected') {
        t._status('reconnecting');
        if (!grace) grace = setTimeout(() => { grace = null; if (['disconnected', 'failed', 'closed'].includes(pc.iceConnectionState) || ['disconnected', 'failed', 'closed'].includes(pc.connectionState)) t._closed(); }, 7000);
      } else if (cs === 'connected' || ice === 'connected' || ice === 'completed') {
        clearTimeout(grace); grace = null;
        t._status('ok');
      }
    };
    ch.addEventListener('open', onOpen);
    ch.onmessage = (e) => t._receive(e.data);
    ch.onclose = () => { clearTimeout(grace); t._closed(); };
    pc.addEventListener('connectionstatechange', onState);
    pc.addEventListener('iceconnectionstatechange', onState);
    t.close = () => {
      clearTimeout(grace); grace = null;
      pc.removeEventListener('connectionstatechange', onState);
      pc.removeEventListener('iceconnectionstatechange', onState);
      ch.removeEventListener('open', onOpen);
      t._closed();
      try { ch.close(); pc.close(); } catch (e) {}
    };
    if (ch.readyState === 'open') flush();
    return t;
  }

  const opened = (pc, ch, ms) => new Promise((res, rej) => {
    if (ch.readyState === 'open') return res();
    let done = false;
    const finish = (fn, arg) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      ch.removeEventListener('open', onOpen);
      ch.removeEventListener('close', onFail);
      pc.removeEventListener('connectionstatechange', onState);
      pc.removeEventListener('iceconnectionstatechange', onState);
      fn(arg);
    };
    const netErr = (timeout) => {
      const e = new Error(T(
        timeout ? 'Connecting took too long. Are both devices on the same Wi-Fi network or hotspot?' : 'Could not connect. Are both devices on the same Wi-Fi network or hotspot?',
        timeout ? 'Verbinden duurde te lang. Zitten beide toestellen op hetzelfde wifi-netwerk of dezelfde hotspot?' : 'Verbinden lukte niet. Zitten beide toestellen op hetzelfde wifi-netwerk of dezelfde hotspot?'
      ));
      e.timeout = true;
      return e;
    };
    const onOpen = () => finish(res);
    const onFail = () => finish(rej, netErr(false));
    const onState = () => {
      if (['failed', 'closed'].includes(pc.connectionState) || ['failed', 'closed'].includes(pc.iceConnectionState)) onFail();
    };
    ch.addEventListener('open', onOpen);
    ch.addEventListener('close', onFail);
    pc.addEventListener('connectionstatechange', onState);
    pc.addEventListener('iceconnectionstatechange', onState);
    const timer = setTimeout(() => finish(rej, netErr(true)), ms || 30000);
    if (ch.readyState === 'closed' || ['failed', 'closed'].includes(pc.connectionState)) onFail();
  });

  App.net = {
    supported: () => 'RTCPeerConnection' in window,
    loopback() {
      let a, b;
      a = makeTransport((s) => setTimeout(() => !b.closed && b._receive(s), 5));
      b = makeTransport((s) => setTimeout(() => !a.closed && a._receive(s), 5));
      a.close = () => { a._closed(); setTimeout(() => b._closed(), 5); };
      b.close = () => { b._closed(); setTimeout(() => a._closed(), 5); };
      return [a, b];
    },
    webrtc: {
      /** Host: creates the first code. Returns { code, noNetwork, accept(answerCode) → Promise<transport>, cancel() }. */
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
            // Wire message handler before open resolves so early guest messages are queued, never dropped
            const t = wireChannel(pc, ch);
            t.peer = sig.meta;
            await opened(pc, ch);
            return t;
          },
          cancel() { try { pc.close(); } catch (e) {} },
        };
      },
      /** Guest: reads the host's code. Returns { code (answer), meta, noNetwork, ready: Promise<transport>, cancel() }. */
      async join(offerCode, meta) {
        const sig = await unpackSignal(offerCode);
        if (sig.type !== 'offer') throw new Error(T("This is an answer code; scan the host's code", 'Dit is een antwoordcode; scan de code van de gastheer'));
        const pc = takePc();
        const chP = new Promise((res, rej) => {
          pc.ondatachannel = (e) => {
            // Wire synchronously inside ondatachannel so early messages from the host are buffered until ready resolves
            const t = wireChannel(pc, e.channel);
            t.peer = sig.meta;
            res({ ch: e.channel, t });
          };
          const onState = () => {
            if (['failed', 'closed'].includes(pc.connectionState) || ['failed', 'closed'].includes(pc.iceConnectionState)) {
              pc.removeEventListener('connectionstatechange', onState);
              pc.removeEventListener('iceconnectionstatechange', onState);
              const e = new Error(T('Could not connect. Are both devices on the same Wi-Fi network or hotspot?', 'Verbinden lukte niet. Zitten beide toestellen op hetzelfde wifi-netwerk of dezelfde hotspot?'));
              e.timeout = true; rej(e);
            }
          };
          pc.addEventListener('connectionstatechange', onState);
          pc.addEventListener('iceconnectionstatechange', onState);
        });
        await pc.setRemoteDescription({ type: 'offer', sdp: sig.sdp });
        await pc.setLocalDescription(await pc.createAnswer());
        await waitIce(pc);
        const code = await packSignal('answer', pc.localDescription.sdp, meta);
        const ready = chP.then(async ({ ch, t }) => { await opened(pc, ch); return t; });
        return { code, meta: sig.meta, ready, noNetwork: candidates(pc.localDescription.sdp) === 0, cancel() { try { pc.close(); } catch (e) {} } };
      },
      /** Guest: start preparing a connection now (call when the scanner opens); join() uses it. */
      warm() {
        if (!('RTCPeerConnection' in window) || warmPc) return;
        try { warmPc = new RTCPeerConnection(rtcConfig()); warmPc._t = Date.now(); warmPc._online = navigator.onLine; } catch (e) { warmPc = null; }
      },
      /** Drops a prepared connection that won't be used (scanning was cancelled). */
      cool() { if (warmPc) { try { warmPc.close(); } catch (e) {} warmPc = null; } },
      _pack: packSignal, _unpack: unpackSignal, _candidates: candidates,
    },
    makeTransport,
  };
})(window.App);
