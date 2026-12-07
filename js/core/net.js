/* Transports voor multiplayer. Allemaal dezelfde interface:
     { send(obj), onMessage(fn), onClose(fn), close(), peer }
   - App.net.loopback(): twee gekoppelde transports op één toestel (tests)
   - App.net.webrtc:     Dichtbij. Verbinding via twee QR-codes (offer/answer), daarna
                         rechtstreeks tussen de toestellen via wifi of hotspot, zonder internet.
   - App.online.room():  Online (js/core/online.js), zelfde interface via de server. */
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

  /* ---------- compacte codering van een SDP voor in een QR-code ---------- */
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
  async function packSignal(type, sdp, meta) {
    const lines = sdp.split(/\r?\n/).filter((l) => KEEP.test(l) && !/ tcp /.test(l)).join('\n');
    return 'SPK' + (type === 'offer' ? 'O' : 'A') + '1:' + (await deflate(JSON.stringify({ s: lines, m: meta || {} })));
  }
  async function unpackSignal(code) {
    code = String(code || '').trim();
    const mm = /^SPK([OA])1:(.+)$/.exec(code);
    if (!mm) throw new Error(T('This is not a Playdeck code', 'Dit is geen Playdeck-code'));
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

  function rtcConfig() {
    // Dichtbij werkt met lokale adressen; met internet helpt een STUN-server bij lastige netwerken.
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
    setTimeout(() => rej(new Error(T('Connecting took too long. Are both devices on the same Wi-Fi network or hotspot?', 'Verbinden duurde te lang. Zitten beide toestellen op hetzelfde wifi-netwerk of dezelfde hotspot?'))), ms || 30000);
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
      /** Gastheer: maakt de eerste code. Geeft { code, accept(answerCode) → Promise<transport> }. */
      async host(meta) {
        const pc = new RTCPeerConnection(rtcConfig());
        const ch = pc.createDataChannel('playdeck', { ordered: true });
        await pc.setLocalDescription(await pc.createOffer());
        await waitIce(pc);
        const code = await packSignal('offer', pc.localDescription.sdp, meta);
        return {
          code,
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
      /** Gast: leest de code van de gastheer. Geeft { code (antwoord), meta, ready: Promise<transport> }. */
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
        return { code, meta: sig.meta, ready, cancel() { try { pc.close(); } catch (e) {} } };
      },
      _pack: packSignal, _unpack: unpackSignal,
    },
    makeTransport,
  };
})(window.App);
