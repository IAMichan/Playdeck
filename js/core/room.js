/* Unified multiplayer room engine (2 to 6+ players) for both Offline (Nearby WebRTC star)
   and Online (Playdeck server party rooms), plus the drop-in `ctx.multiplayer({...})` component.

   Any game gets full 2..6 player Online + Offline multiplayer with one call:
     ctx.multiplayer({
       min: 2, max: 6,
       options: [{ key: 'rounds', label: 'Rounds', choices: [['3', '3'], ['5', '5']], def: '5' }],
       onStart(room, stage, startInfo) { ... },
     });

   Room API (identical over Nearby, Online, legacy 2-player transports and in-memory loopback):
     room.via         'nearby' | 'online' | 'loopback'
     room.host        boolean (true on seat 0)
     room.seat        0..N-1 (this device's seat index)
     room.players     [{ seat, id, name, avatar, color, seatColor, host, local, remote, connected }]
     room.me          the local player object from room.players
     room.seed        shared round seed
     room.options     shared host options object
     room.code        4-digit room code (Online host/guest) or null
     room.started     boolean
     room.closed      boolean
     room.status      'ok' | 'reconnecting' | 'closed'
     room.send(msg)              broadcast to all other players (1-hop online, host-relayed nearby)
     room.sendToHost(msg)        send directly to seat 0 (no-op on host)
     room.sendTo(seat, msg)      private message to one seat (server RLS online, direct channel nearby)
     room.onMessage(fn)          fn(msg, fromSeat, meta) — meta: { kind: 'broadcast'|'host'|'private' }
     room.onPlayers(fn)          fn(players)
     room.onLobby(fn)            fn({ players, options })
     room.onStart(fn)            fn({ seed, options, seat, players, private, data })
     room.onBack(fn)             fn({ players, options })
     room.onLeave(fn)            fn(player)
     room.onClose(fn)            fn(reason)
     room.onStatus(fn)           fn('ok' | 'reconnecting' | 'closed')
     room.onRematch(fn)          fn({ seed, round, fromSeat, data })
     room.setOptions(opts)       host: update and broadcast lobby options
     room.start(extra?)          host: start round (supports privateFor(seat, player, players) -> obj)
     room.returnToLobby()        host: return everyone to the lobby without disconnecting
     room.rematch(seed?, data?)  request another round (handles simultaneous clicks via tiebreak)
     room.kick(seat)             host: remove a player in the lobby
     room.close()                leave/close cleanly */
(function (App) {
  'use strict';
  const { h, icon } = App;
  const T = App.T;

  const SEAT_TOKENS = ['red', 'blue', 'green', 'orange', 'purple', 'teal', 'pink', 'yellow'];
  const PALETTE = ['#D6453D', '#3A78C9', '#4E9F5E', '#EE8E33', '#8B5CF6', '#14919B', '#D9468F', '#B48A28'];
  const cleanName = (s) => String(s || '?').trim().slice(0, 20) || '?';
  const cleanAvatar = (s) => String(s || '').slice(0, 8);
  const initial = (n) => String(n || '?').trim().slice(0, 1).toUpperCase() || '?';
  const seatToken = (i) => 'var(--p-' + SEAT_TOKENS[i % SEAT_TOKENS.length] + ')';

  /** Assigns distinct colours across seats while keeping each player's chosen colour when unused. */
  function assignColors(list) {
    const used = new Set();
    return list.map((p, i) => {
      let c = p.c && typeof p.c === 'string' ? p.c : null;
      const low = c ? c.toLowerCase() : '';
      if (!c || used.has(low)) c = PALETTE.find((x) => !used.has(x.toLowerCase())) || PALETTE[i % PALETTE.length];
      used.add(c.toLowerCase());
      return c;
    });
  }

  function formatPlayers(raw, mySeat) {
    const colors = assignColors(raw);
    return raw.map((p, i) => ({
      seat: i,
      id: p.id || 's' + i,
      name: cleanName(p.n),
      avatar: cleanAvatar(p.a),
      color: colors[i],
      seatColor: seatToken(i),
      host: i === 0,
      local: i === mySeat,
      remote: i !== mySeat,
      connected: p.connected !== false,
    }));
  }

  function compactPlayers(raw) {
    return raw.map((p) => ({ id: p.id, n: p.n, a: p.a, c: p.c, ...(p.connected === false ? { off: 1 } : {}) }));
  }

  function expandPlayers(pl) {
    return (pl || []).map((p, i) => ({
      id: p.id || 's' + i,
      n: cleanName(p.n),
      a: cleanAvatar(p.a),
      c: p.c || null,
      connected: !p.off,
    }));
  }

  /** Event list with unsubscribe return and optional replay queue. */
  function emitter(queued) {
    const list = [], queue = [];
    return {
      on(fn) {
        if (typeof fn !== 'function') return () => {};
        list.push(fn);
        if (queued && queue.length) queue.splice(0).forEach((args) => fn(...args));
        return () => { const i = list.indexOf(fn); if (i >= 0) list.splice(i, 1); };
      },
      emit(...args) {
        if (queued && !list.length) { queue.push(args); return; }
        list.slice().forEach((fn) => { try { fn(...args); } catch (e) { console.error('[Playdeck room]', e); } });
      },
      clear() { list.length = 0; queue.length = 0; },
    };
  }

  /** Parses any scanned QR code or pasted link/code into a structured join target. */
  function parseJoinCode(raw) {
    const s = String(raw || '').trim();
    if (!s) return null;
    if (/^SPKO/i.test(s)) return { kind: 'nearby-offer', code: s };
    if (/^SPKA/i.test(s)) return { kind: 'nearby-answer', code: s };
    const hash = s.match(/#\/join\/(\d{4,6})\b/i);
    if (hash) return { kind: 'online-code', code: hash[1] };
    const digits = s.replace(/[\s-]/g, '');
    if (/^\d{4,6}$/.test(digits)) return { kind: 'online-code', code: digits };
    return null;
  }

  /** Shared helper for party/online error messages. */
  function onlineError(e) {
    if (e && (e.partyUnsupported || e.status === 404 || /function|schema/i.test((e && e.message) || ''))) {
      return T('Online group rooms are not available on this server yet. Use Nearby.', 'Online groepskamers zijn nog niet beschikbaar op deze server. Gebruik Dichtbij.');
    }
    if (/not found|no room|open/i.test((e && e.message) || '')) {
      return T("This room doesn't exist, is full, or has already started", 'Deze kamer bestaat niet, is vol of is al begonnen');
    }
    if (/timed out|network|fetch/i.test((e && e.message) || '')) {
      return T('No connection to the server.', 'Geen verbinding met de server.');
    }
    return T('Could not connect', 'Verbinden mislukt');
  }

  /* ---------- pending join handover (from #/join/<code>, #/online, #/nearby -> game) ---------- */
  let pendingJoin = null;
  function setPending(p) {
    if (pendingJoin && pendingJoin !== p) cancelPending(pendingJoin);
    pendingJoin = p || null;
  }
  function takePending(gameId) {
    if (!pendingJoin) return null;
    if (gameId && pendingJoin.gameId && pendingJoin.gameId !== gameId) return null;
    const p = pendingJoin;
    pendingJoin = null;
    return p;
  }
  function cancelPending(p) {
    if (!p) return;
    try { p.nearby && p.nearby.cancel && p.nearby.cancel(); } catch (_e) {}
    try { p.online && p.online.transport && p.online.transport.close(); } catch (_e) {}
    try { p.room && p.room.close && p.room.close(); } catch (_e) {}
  }

  /* ---------- core star-topology room builder ---------- */
  function createHostRoom(via, game, cfg) {
    const me = App.profile.active();
    const min = Math.max(2, (cfg && cfg.min) || 2);
    const max = Math.max(min, Math.min(8, (cfg && cfg.max) || 6));
    let options = Object.assign({}, (cfg && cfg.options) || {});
    let seed = App.randomSeed();
    let code = null;
    let started = false;
    let closed = false;
    let status = 'ok';
    let round = 0;
    let roundSeed = seed;
    let onlineTransport = null;
    let hostId = 'host';
    let peerSeq = 0;
    let pendingOffer = null;
    const peers = []; // [{ id, seat, n, a, c, connected, status, send, close }]

    const evMsg = emitter(true);
    const evPlayers = emitter(false);
    const evLobby = emitter(false);
    const evStart = emitter(true);
    const evBack = emitter(false);
    const evLeave = emitter(false);
    const evClose = emitter(false);
    const evStatus = emitter(false);
    const evRematch = emitter(false);

    const rawList = () => [{ id: hostId, n: me.name, a: me.avatar, c: me.color, connected: true }].concat(peers);
    let players = formatPlayers(rawList(), 0);

    function refreshPlayers() {
      peers.forEach((p, i) => { p.seat = i + 1; });
      players = formatPlayers(rawList(), 0);
      evPlayers.emit(players);
      return players;
    }

    function setStatus(next) {
      if (next === status) return;
      status = next;
      evStatus.emit(next);
    }

    function recomputeNearbyStatus() {
      if (closed) return;
      const reconnecting = peers.some((p) => p.connected && p.status === 'reconnecting');
      setStatus(reconnecting ? 'reconnecting' : 'ok');
    }

    function sendAll(env, exceptSeat) {
      if (closed) return;
      if (via === 'online' && onlineTransport) {
        if (exceptSeat == null) { onlineTransport.send(env, null); return; }
        peers.forEach((p) => { if (p.connected && p.seat !== exceptSeat) p.send(env); });
        return;
      }
      peers.forEach((p) => { if (p.connected && p.seat !== exceptSeat) p.send(env); });
    }

    function broadcastLobby(type) {
      const pl = compactPlayers(rawList());
      sendAll({ _r: 1, t: type || 'lob', pl, o: options });
      evLobby.emit({ players, options: Object.assign({}, options) });
    }

    function handlePeerMessage(peer, env) {
      if (closed || !env || !env._r) return;
      if (env.t === 'bye') { peerGone(peer); return; }
      if (env.t === 'b') {
        // relay to other peers over Nearby (Online broadcasts directly in 1 hop, so only host receives host-targeted or broadcast)
        if (via !== 'online') sendAll({ _r: 1, t: 'b', from: peer.seat, d: env.d }, peer.seat);
        evMsg.emit(env.d, peer.seat, { kind: 'broadcast' });
        return;
      }
      if (env.t === 'h') {
        evMsg.emit(env.d, peer.seat, { kind: 'host' });
        return;
      }
      if (env.t === 'p') {
        if (env.to === 0) {
          evMsg.emit(env.d, peer.seat, { kind: 'private' });
        } else if (via !== 'online' && env.to > 0) {
          const dst = peers.find((x) => x.seat === env.to && x.connected);
          if (dst) dst.send({ _r: 1, t: 'p', from: peer.seat, d: env.d });
        }
        return;
      }
      if (env.t === 'rem') {
        const r = env.r != null ? env.r : round + 1;
        const s = env.seed != null ? env.seed >>> 0 : App.randomSeed();
        if (r > round || (r === round && s < roundSeed)) {
          round = r; roundSeed = s; seed = s;
          if (via !== 'online') sendAll({ _r: 1, t: 'rem', r, seed: s, from: peer.seat, data: env.data }, peer.seat);
          evRematch.emit({ seed: s, round: r, fromSeat: peer.seat, data: env.data });
        }
      }
    }

    function peerGone(peer, kicked) {
      if (closed) return;
      const idx = peers.indexOf(peer);
      if (idx < 0 || !peer.connected) return;
      const playerSnap = players[peer.seat] || { seat: peer.seat, id: peer.id, name: cleanName(peer.n), avatar: cleanAvatar(peer.a), remote: true };
      if (started) {
        // keep seat index stable during an active round
        peer.connected = false;
        refreshPlayers();
        sendAll({ _r: 1, t: 'left', seat: peer.seat });
        evLeave.emit(Object.assign({}, playerSnap, { connected: false }));
      } else {
        peers.splice(idx, 1);
        refreshPlayers();
        broadcastLobby('lob');
        if (!kicked) evLeave.emit(Object.assign({}, playerSnap, { connected: false }));
      }
      recomputeNearbyStatus();
    }

    function cancelOffer() {
      if (pendingOffer) {
        try { pendingOffer.cancel(); } catch (_e) {}
        pendingOffer = null;
      }
    }

    const room = {
      via, host: true, min, max,
      get seat() { return 0; },
      get players() { return players; },
      get me() { return players[0]; },
      get seed() { return seed; },
      get options() { return Object.assign({}, options); },
      get code() { return code; },
      get started() { return started; },
      get closed() { return closed; },
      get status() { return status; },
      get gameId() { return game.id; },

      send(msg) {
        if (closed) return;
        sendAll({ _r: 1, t: 'b', from: 0, d: msg });
      },
      sendToHost() { /* already host */ },
      sendTo(seat, msg) {
        if (closed || seat === 0) return;
        const p = peers.find((x) => x.seat === seat && x.connected);
        if (p) p.send({ _r: 1, t: 'p', from: 0, d: msg });
      },
      setOptions(next) {
        options = Object.assign({}, next || {});
        if (!started && !closed) broadcastLobby('lob');
      },
      kick(seat) {
        if (closed || started || seat <= 0) return;
        const p = peers.find((x) => x.seat === seat);
        if (!p) return;
        try { p.send({ _r: 1, t: 'kick' }); p.close && p.close(); } catch (_e) {}
        peerGone(p, true);
      },
      start(extra) {
        if (closed) return null;
        const connectedCount = 1 + peers.filter((p) => p.connected).length;
        if (connectedCount < min) return null;
        cancelOffer();
        // drop any disconnected peers before assigning final seats
        for (let i = peers.length - 1; i >= 0; i--) if (!peers[i].connected) peers.splice(i, 1);
        started = true;
        round = 0;
        if (extra && extra.options) options = Object.assign({}, extra.options);
        seed = extra && extra.seed != null ? extra.seed >>> 0 : App.randomSeed();
        roundSeed = seed;
        refreshPlayers();
        const pl = compactPlayers(rawList());
        const privFor = (s) => {
          if (!extra || !extra.privateFor) return null;
          return typeof extra.privateFor === 'function' ? extra.privateFor(s, players[s], players) : extra.privateFor[s] || null;
        };
        const data = extra && extra.data !== undefined ? extra.data : null;
        peers.forEach((p) => {
          p.send({ _r: 1, t: 'go', seed, o: options, pl, seat: p.seat, priv: privFor(p.seat), data });
        });
        const startInfo = { seed, options: Object.assign({}, options), seat: 0, players, private: privFor(0), data };
        evStart.emit(startInfo);
        return startInfo;
      },
      returnToLobby() {
        if (closed) return;
        started = false;
        for (let i = peers.length - 1; i >= 0; i--) if (!peers[i].connected) peers.splice(i, 1);
        refreshPlayers();
        broadcastLobby('back');
        evBack.emit({ players, options: Object.assign({}, options) });
      },
      rematch(nextSeed, data) {
        if (closed) return;
        const r = round + 1;
        const s = nextSeed != null ? nextSeed >>> 0 : App.randomSeed();
        round = r; roundSeed = s; seed = s;
        sendAll({ _r: 1, t: 'rem', r, seed: s, from: 0, data: data === undefined ? null : data });
        evRematch.emit({ seed: s, round: r, fromSeat: 0, data: data === undefined ? null : data });
      },
      /** Nearby host: creates a WebRTC offer for adding the next player. */
      async createNearbyOffer() {
        if (via !== 'nearby') throw new Error('Not a Nearby room');
        if (closed || started) throw new Error('Room already started');
        if (peers.length >= max - 1) throw new Error(T('Room is full', 'Kamer is vol'));
        cancelOffer();
        const offer = await App.net.webrtc.host({ n: cleanName(me.name), a: cleanAvatar(me.avatar), g: game.id, r: 1 });
        if (closed || started) { offer.cancel(); return null; }
        pendingOffer = offer;
        return {
          code: offer.code,
          noNetwork: offer.noNetwork,
          cancel() { if (pendingOffer === offer) pendingOffer = null; offer.cancel(); },
          async accept(answerCode) {
            const t = await offer.accept(answerCode);
            if (pendingOffer === offer) pendingOffer = null;
            if (closed || started || peers.length >= max - 1) {
              try { t.send({ _r: 1, t: 'full' }); t.close(); } catch (_e) {}
              throw new Error(T('Room is full or already started', 'Kamer is vol of al begonnen'));
            }
            const p = {
              id: 'p' + (++peerSeq),
              seat: peers.length + 1,
              n: cleanName(t.peer && t.peer.n),
              a: cleanAvatar(t.peer && t.peer.a),
              c: (t.peer && t.peer.c) || null,
              connected: true,
              status: 'ok',
              send: (m) => t.send(m),
              close: () => t.close(),
            };
            peers.push(p);
            t.onMessage((m) => handlePeerMessage(p, m));
            t.onClose(() => peerGone(p));
            t.onStatus && t.onStatus((st) => { p.status = st; recomputeNearbyStatus(); });
            p.send({ _r: 1, t: 'me', id: p.id, seat: p.seat });
            App.sfx.good();
            refreshPlayers();
            broadcastLobby('lob');
            return players[p.seat];
          },
        };
      },
      /** Internal hook used by hostOnline and loopback. */
      _attachOnline(r) {
        onlineTransport = r.transport;
        code = r.info.code;
        hostId = r.info.me || 'host';
        refreshPlayers();
        r.transport.onMessage((m, from) => {
          if (closed || !m || !m._r) return;
          let p = peers.find((x) => x.id === from);
          if (m.t === 'hi') {
            if (p) {
              if (!started) r.transport.send({ _r: 1, t: 'lob', pl: compactPlayers(rawList()), o: options }, from);
              return;
            }
            if (started || peers.length >= max - 1) {
              r.transport.send({ _r: 1, t: 'full' }, from);
              return;
            }
            p = {
              id: from,
              seat: peers.length + 1,
              n: cleanName(m.n),
              a: cleanAvatar(m.a),
              c: m.c || null,
              connected: true,
              status: 'ok',
              send: (x) => r.transport.send(x, from),
              close: null,
            };
            peers.push(p);
            App.sfx.good();
            refreshPlayers();
            broadcastLobby('lob');
            return;
          }
          if (p) handlePeerMessage(p, m);
        });
        r.transport.onStatus && r.transport.onStatus((st) => setStatus(st));
        r.transport.onClose(() => {
          if (closed) return;
          closed = true;
          setStatus('closed');
          evClose.emit('disconnect');
        });
      },
      _addLoopPeer(peer) {
        peers.push(peer);
        refreshPlayers();
        broadcastLobby('lob');
      },
      _onPeerMsg: handlePeerMessage,
      _onPeerGone: peerGone,
      onMessage: evMsg.on,
      onPlayers: evPlayers.on,
      onLobby: evLobby.on,
      onStart: evStart.on,
      onBack: evBack.on,
      onLeave: evLeave.on,
      onClose: evClose.on,
      onStatus: evStatus.on,
      onRematch: evRematch.on,
      close() {
        if (closed) return;
        closed = true;
        cancelOffer();
        try {
          if (via === 'online' && onlineTransport) {
            onlineTransport.send({ _r: 1, t: 'bye' }, null);
            onlineTransport.close();
          } else {
            peers.forEach((p) => { try { p.send({ _r: 1, t: 'bye' }); p.close && p.close(); } catch (_e) {} });
          }
        } catch (_e) {}
        setStatus('closed');
        evClose.emit('local');
      },
    };
    return room;
  }

  function createGuestRoom(via, info) {
    const me = App.profile.active();
    let seat = info.seat != null ? info.seat : 1;
    let options = Object.assign({}, info.options || {});
    let seed = info.seed != null ? info.seed >>> 0 : 0;
    const code = info.code || null;
    const hostId = info.hostId || 'host';
    let myId = info.me || 'guest';
    let started = false;
    let closed = false;
    let status = 'ok';
    let round = 0;
    let roundSeed = seed;
    let raw = [
      { id: hostId, n: cleanName(info.hostName), a: cleanAvatar(info.hostAvatar), c: null, connected: true },
      { id: myId, n: cleanName(me.name), a: cleanAvatar(me.avatar), c: me.color, connected: true },
    ];
    let players = formatPlayers(raw, seat);

    const evMsg = emitter(true);
    const evPlayers = emitter(false);
    const evLobby = emitter(false);
    const evStart = emitter(true);
    const evBack = emitter(false);
    const evLeave = emitter(false);
    const evClose = emitter(false);
    const evStatus = emitter(false);
    const evRematch = emitter(false);

    let sendToHostFn = () => {};
    let sendBroadcastFn = () => {};
    let sendToPeerFn = () => {};
    let closeTransportFn = () => {};
    let hiTimer = null;

    const stopHi = () => { if (hiTimer) { clearInterval(hiTimer); hiTimer = null; } };

    function setStatus(next) {
      if (next === status) return;
      status = next;
      evStatus.emit(next);
    }

    function updateFromRoster(pl, opts) {
      raw = expandPlayers(pl);
      const found = raw.findIndex((p) => p.id === myId);
      if (found >= 0) seat = found;
      else if (seat >= raw.length) seat = Math.max(1, raw.length - 1);
      if (opts) options = Object.assign({}, opts);
      players = formatPlayers(raw, seat);
      evPlayers.emit(players);
    }

    function handleIncoming(env, senderId) {
      if (closed || !env || !env._r) return;
      const fromHost = via !== 'online' || !senderId || senderId === hostId;
      if (env.t === 'me' && fromHost) {
        if (env.id) myId = env.id;
        if (env.seat != null) seat = env.seat;
        return;
      }
      if (env.t === 'lob' && fromHost) {
        stopHi();
        updateFromRoster(env.pl, env.o);
        evLobby.emit({ players, options: Object.assign({}, options) });
        return;
      }
      if (env.t === 'back' && fromHost) {
        stopHi();
        started = false;
        updateFromRoster(env.pl, env.o);
        evBack.emit({ players, options: Object.assign({}, options) });
        evLobby.emit({ players, options: Object.assign({}, options) });
        return;
      }
      if (env.t === 'go' && fromHost) {
        stopHi();
        started = true;
        round = 0;
        seed = env.seed >>> 0;
        roundSeed = seed;
        seat = env.seat != null ? env.seat : seat;
        if (env.o) options = Object.assign({}, env.o);
        raw = expandPlayers(env.pl);
        players = formatPlayers(raw, seat);
        evPlayers.emit(players);
        evStart.emit({ seed, options: Object.assign({}, options), seat, players, private: env.priv || null, data: env.data !== undefined ? env.data : null });
        return;
      }
      if (env.t === 'left' && fromHost) {
        if (raw[env.seat]) {
          raw[env.seat].connected = false;
          players = formatPlayers(raw, seat);
          evPlayers.emit(players);
          evLeave.emit(players[env.seat]);
        }
        return;
      }
      if ((env.t === 'full' || env.t === 'kick' || env.t === 'bye') && fromHost) {
        stopHi();
        const reason = env.t === 'full' ? 'full' : env.t === 'kick' ? 'kicked' : 'host-left';
        closed = true;
        try { closeTransportFn(); } catch (_e) {}
        setStatus('closed');
        evClose.emit(reason);
        return;
      }
      if (env.t === 'b' || env.t === 'p') {
        let from = env.from;
        if (from == null && senderId) from = players.findIndex((p) => p.id === senderId);
        evMsg.emit(env.d, Math.max(0, from || 0), { kind: env.t === 'p' ? 'private' : 'broadcast' });
        return;
      }
      if (env.t === 'rem') {
        const r = env.r != null ? env.r : round + 1;
        const s = env.seed != null ? env.seed >>> 0 : App.randomSeed();
        if (r > round || (r === round && s < roundSeed)) {
          round = r; roundSeed = s; seed = s;
          let from = env.from;
          if (from == null && senderId) from = players.findIndex((p) => p.id === senderId);
          evRematch.emit({ seed: s, round: r, fromSeat: Math.max(0, from || 0), data: env.data });
        }
      }
    }

    const room = {
      via, host: false,
      hostName: cleanName(info.hostName),
      hostAvatar: cleanAvatar(info.hostAvatar),
      get seat() { return seat; },
      get players() { return players; },
      get me() { return players[seat] || players[1]; },
      get seed() { return seed; },
      get options() { return Object.assign({}, options); },
      get code() { return code; },
      get started() { return started; },
      get closed() { return closed; },
      get status() { return status; },
      get gameId() { return info.game || null; },

      send(msg) {
        if (closed) return;
        sendBroadcastFn({ _r: 1, t: 'b', from: seat, d: msg });
      },
      sendToHost(msg) {
        if (closed) return;
        sendToHostFn({ _r: 1, t: 'h', from: seat, d: msg });
      },
      sendTo(targetSeat, msg) {
        if (closed || targetSeat === seat) return;
        sendToPeerFn(targetSeat, { _r: 1, t: 'p', from: seat, to: targetSeat, d: msg });
      },
      rematch(nextSeed, data) {
        if (closed) return;
        const r = round + 1;
        const s = nextSeed != null ? nextSeed >>> 0 : App.randomSeed();
        round = r; roundSeed = s; seed = s;
        sendBroadcastFn({ _r: 1, t: 'rem', r, seed: s, from: seat, data: data === undefined ? null : data });
        evRematch.emit({ seed: s, round: r, fromSeat: seat, data: data === undefined ? null : data });
      },
      _attachNearby(t) {
        sendToHostFn = (m) => t.send(m);
        sendBroadcastFn = (m) => t.send(m);
        sendToPeerFn = (_targetSeat, m) => t.send(m);
        closeTransportFn = () => t.close();
        t.onMessage((m) => handleIncoming(m));
        t.onStatus && t.onStatus((st) => setStatus(st));
        t.onClose(() => {
          if (closed) return;
          closed = true;
          setStatus('closed');
          evClose.emit('disconnect');
        });
      },
      _attachOnline(t) {
        sendToHostFn = (m) => t.send(m, hostId);
        sendBroadcastFn = (m) => t.send(m, null);
        sendToPeerFn = (targetSeat, m) => {
          const dst = players[targetSeat];
          if (dst && dst.id) t.send(m, dst.id);
        };
        closeTransportFn = () => t.close();
        t.onMessage((m, from) => handleIncoming(m, from));
        t.onStatus && t.onStatus((st) => setStatus(st));
        t.onClose(() => {
          if (closed) return;
          stopHi();
          closed = true;
          setStatus('closed');
          evClose.emit('disconnect');
        });
        const sayHi = () => {
          if (closed) return stopHi();
          t.send({ _r: 1, t: 'hi', n: cleanName(me.name), a: cleanAvatar(me.avatar), c: me.color }, hostId);
        };
        let tries = 0;
        sayHi();
        hiTimer = setInterval(() => {
          tries++;
          if (closed || tries >= 12) return stopHi();
          sayHi();
        }, 1200);
      },
      _attachLoop(sendFn, closeFn) {
        sendToHostFn = sendFn;
        sendBroadcastFn = sendFn;
        sendToPeerFn = (_s, m) => sendFn(m);
        closeTransportFn = closeFn;
      },
      _deliver: handleIncoming,
      onMessage: evMsg.on,
      onPlayers: evPlayers.on,
      onLobby: evLobby.on,
      onStart: evStart.on,
      onBack: evBack.on,
      onLeave: evLeave.on,
      onClose: evClose.on,
      onStatus: evStatus.on,
      onRematch: evRematch.on,
      close() {
        if (closed) return;
        stopHi();
        closed = true;
        try { sendToHostFn({ _r: 1, t: 'bye' }); } catch (_e) {}
        try { closeTransportFn(); } catch (_e) {}
        setStatus('closed');
        evClose.emit('local');
      },
    };
    return room;
  }

  /** Adapts an existing 2-player transport (Nearby 2p or Online 2p roomTransport) to the Room API.
      Messages pass through untouched so both legacy 2p games and multi-player consumers share one interface. */
  function fromLegacy(net, info) {
    const me = App.profile.active();
    const isHost = !!info.host;
    const seat = isHost ? 0 : 1;
    const raw = isHost
      ? [{ id: 'host', n: me.name, a: me.avatar, c: me.color, connected: true }, { id: 'guest', n: info.opponent || T('Opponent', 'Tegenstander'), a: info.opponentAvatar || '🙂', c: null, connected: true }]
      : [{ id: 'host', n: info.opponent || T('Opponent', 'Tegenstander'), a: info.opponentAvatar || '🙂', c: null, connected: true }, { id: 'guest', n: me.name, a: me.avatar, c: me.color, connected: true }];
    let players = formatPlayers(raw, seat);
    let closed = !!net.closed;
    let status = net.status || 'ok';
    const evMsg = emitter(true), evLeave = emitter(false), evClose = emitter(false), evStatus = emitter(false);

    net.onMessage((m) => {
      if (m && m.t === 'bye') {
        const other = players[1 - seat];
        if (other && other.connected) {
          raw[1 - seat].connected = false;
          players = formatPlayers(raw, seat);
          evLeave.emit(players[1 - seat]);
        }
      }
      evMsg.emit(m, 1 - seat, { kind: 'broadcast' });
    });
    net.onStatus && net.onStatus((st) => { status = st; evStatus.emit(st); });
    net.onClose && net.onClose(() => {
      if (closed) return;
      closed = true; status = 'closed';
      evClose.emit('disconnect');
    });

    return {
      via: info.mode || 'online',
      host: isHost,
      seat,
      get players() { return players; },
      get me() { return players[seat]; },
      seed: info.seed,
      options: info.options || {},
      code: info.code || null,
      started: true,
      get closed() { return closed; },
      get status() { return status; },
      legacy: true,
      send(m) { if (!closed) net.send(m); },
      sendToHost(m) { if (!closed && !isHost) net.send(m); },
      sendTo(targetSeat, m) { if (!closed && targetSeat !== seat) net.send(m); },
      onMessage: evMsg.on,
      onPlayers: () => () => {},
      onLobby: () => () => {},
      onStart: () => () => {},
      onBack: () => () => {},
      onLeave: evLeave.on,
      onClose: evClose.on,
      onStatus: evStatus.on,
      onRematch: () => () => {},
      close() {
        if (closed) return;
        closed = true; status = 'closed';
        try { net.send({ t: 'bye' }); } catch (_e) {}
        try { net.close(); } catch (_e) {}
        evClose.emit('local');
      },
    };
  }

  /** Creates N (2..8) in-memory connected Room instances [host, guest1, ...] for instant tests and demos. */
  function loopback(count, opts) {
    const n = Math.max(2, Math.min(8, count || 2));
    const game = { id: (opts && opts.gameId) || 'test' };
    const names = (opts && opts.names) || ['Anna', 'Bram', 'Cleo', 'Daan', 'Eva', 'Finn', 'Gwen', 'Hugo'];
    const host = createHostRoom('loopback', game, { min: 2, max: n, options: opts && opts.options });
    const guests = [];
    for (let i = 1; i < n; i++) {
      const id = 'loop-' + i;
      const g = createGuestRoom('loopback', { game: game.id, hostId: 'host', hostName: names[0], hostAvatar: '🦊', me: id, seat: i, options: opts && opts.options });
      const peer = {
        id, seat: i, n: names[i] || 'P' + (i + 1), a: '🙂', c: PALETTE[i % PALETTE.length], connected: true, status: 'ok',
        send: (m) => queueMicrotask(() => g._deliver(JSON.parse(JSON.stringify(m)), 'host')),
        close: () => {},
      };
      g._attachLoop(
        (m) => queueMicrotask(() => host._onPeerMsg(peer, JSON.parse(JSON.stringify(m)))),
        () => queueMicrotask(() => host._onPeerGone(peer)),
      );
      host._addLoopPeer(peer);
      guests.push(g);
    }
    return [host].concat(guests);
  }

  /** Creates a host room over Online party rooms (sk_party_create). */
  async function hostOnline(game, cfg) {
    const room = createHostRoom('online', game, cfg);
    const r = await App.online.party.create(game, (cfg && cfg.options) || {});
    room._attachOnline(r);
    return room;
  }

  /** Joins an Online party room (pass either a 4-digit code or an existing `App.online.party.join` result). */
  async function joinOnline(codeOrRes) {
    const r = typeof codeOrRes === 'string' || typeof codeOrRes === 'number'
      ? await App.online.party.join(String(codeOrRes))
      : codeOrRes;
    const room = createGuestRoom('online', r.info);
    room._attachOnline(r.transport);
    return room;
  }

  /** Creates a host room over Nearby (WebRTC star). */
  function hostNearby(game, cfg) {
    return createHostRoom('nearby', game, cfg);
  }

  /** Wraps an already-opened Nearby WebRTC transport (from `j.ready`) as a guest Room. */
  function attachNearbyGuest(meta, transport) {
    const room = createGuestRoom('nearby', {
      game: meta && meta.g,
      hostName: (meta && meta.n) || T('Host', 'Host'),
      hostAvatar: (meta && meta.a) || '',
      me: 'guest-' + App.randomSeed(),
    });
    room._attachNearby(transport);
    return room;
  }

  /* ---------- Shared UI building blocks (reused by ctx.multiplayer and shell lobby) ---------- */
  function airplaneHelp(game, open, onBeforeLeave) {
    const local = game && game.players && game.players.max >= 2 && !(game.multiplayer && game.multiplayer.devicesOnly)
      ? h('button', { class: 'btn', onclick: () => { onBeforeLeave && onBeforeLeave(); App.shell.go('#/' + game.id); } }, icon('users'), T('Play together on this device', 'Samen op dit toestel'))
      : null;
    return h('details', { class: 'pg-sec lb-help', open: open || null },
      h('summary', null, h('b', null, T('No internet, on a plane?', 'Geen internet, in het vliegtuig?'))),
      h('ol', { class: 'lb-steps' },
        h('li', null, T('Leave airplane mode on and switch Wi-Fi back on, on every device. Nearby needs no internet, only a shared local network.', 'Laat de vliegtuigmodus aan en zet wifi weer aan, op elk toestel. Dichtbij heeft geen internet nodig, alleen een gedeeld lokaal netwerk.')),
        h('li', null, T("Put all devices on the same network: the plane's Wi-Fi (you don't need to buy internet; some planes block devices from seeing each other), or a hotspot from one device. Many Android phones can start a hotspot in airplane mode; an iPhone needs a mobile network for its hotspot. A laptop hotspot works too.", 'Zet alle toestellen op hetzelfde netwerk: de wifi van het vliegtuig (je hoeft geen internet te kopen; sommige vliegtuigen laten toestellen elkaar niet zien), of een hotspot van één toestel. Veel Android-telefoons kunnen in vliegtuigmodus een hotspot maken; een iPhone heeft voor zijn hotspot een mobiel netwerk nodig. Een hotspot van een laptop werkt ook.')),
        h('li', null, T("Scan each other's QR code. After that the game runs directly between the devices.", 'Scan elkaars QR-code. Daarna loopt het spel rechtstreeks tussen de toestellen.'))),
      h('p', { class: 'pg-note' }, T('No network at all? Then play together on one device: take turns, split screen or a whole game night.', 'Helemaal geen netwerk? Speel dan samen op één toestel: om de beurt, met een gedeeld scherm of een hele spelavond.')),
      h('div', { class: 'lb-help-actions' }, local,
        h('button', { class: 'btn', onclick: () => { onBeforeLeave && onBeforeLeave(); App.shell.go('#/party'); } }, icon('trophy'), T('Game night on one device', 'Spelavond op één toestel'))));
  }

  function noNetworkBox(game, onBeforeLeave) {
    return h('div', { class: 'lb-warn', role: 'alert' },
      h('b', null, T('This device has no network', 'Dit toestel heeft geen netwerk')),
      h('small', null, T('Airplane mode with Wi-Fi off? Switch Wi-Fi on (airplane mode can stay on) and join the same Wi-Fi or hotspot as the other devices, then try again.', 'Vliegtuigmodus met wifi uit? Zet wifi aan (de vliegtuigmodus mag aan blijven) en kies hetzelfde wifi-netwerk of dezelfde hotspot als de andere toestellen. Probeer het daarna opnieuw.')),
      airplaneHelp(game, false, onBeforeLeave));
  }

  /** Renders a room code card with Share, Copy and an expandable Join QR code. */
  function onlineCodeCard(code, gameName, shareText) {
    const link = location.origin + location.pathname + '#/join/' + code;
    const qrWrap = h('div', { class: 'rm-join-qr', hidden: true });
    const qrBtn = h('button', {
      class: 'btn sm',
      type: 'button',
      onclick: () => {
        const show = qrWrap.hidden;
        if (show && !qrWrap.childElementCount) {
          qrWrap.append(
            h('div', { class: 'qr-box', html: App.qr.svg(link, 4) || '' }),
            h('p', { class: 'pg-note' }, T('Friends can scan this QR code to join right away.', 'Vrienden kunnen deze QR-code scannen om meteen mee te doen.')),
          );
        }
        qrWrap.hidden = !show;
        qrBtn.setAttribute('aria-expanded', String(show));
      },
      'aria-expanded': 'false',
    }, icon('qr'), T('QR code', 'QR-code'));
    return h('div', { class: 'room-code' },
      h('small', null, T('Room code', 'Kamercode')),
      h('b', null, code),
      h('div', { class: 'rm-code-actions' },
        h('button', {
          class: 'btn sm',
          type: 'button',
          onclick: () => App.share({ text: shareText || T(`Join my ${gameName} game in Playdeck! Code: ${code}`, `Doe mee met mijn ${gameName}-potje in Playdeck! Code: ${code}`), url: link }),
        }, icon('share'), T('Share invite', 'Deel uitnodiging')),
        h('button', { class: 'btn sm', type: 'button', onclick: () => App.share({ text: code }) }, icon('copy'), T('Copy', 'Kopieer')),
        qrBtn),
      qrWrap);
  }

  /** Renders a single player chip in a lobby roster. */
  function playerRow(p, opts) {
    const cls = 'rm-pl' + (opts && opts.playerClass ? ' ' + opts.playerClass : '') + (p.connected === false ? ' off' : '');
    const badge = h('span', { class: 'rm-ava', style: { '--sc': p.seatColor } }, initial(p.name));
    const right = p.host
      ? h('small', null, T('host', 'host'))
      : opts && opts.onKick
        ? h('button', { class: 'btn sm ghost', type: 'button', 'aria-label': T('Remove ', 'Verwijder ') + p.name, onclick: () => opts.onKick(p) }, icon('x'))
        : p.local ? h('small', null, T('you', 'jij')) : null;
    return h('div', { class: cls }, badge, h('b', null, p.name), right);
  }

  /* ---------- Drop-in Multiplayer Component: App.room.mount(root, ctx, cfg) ---------- */
  function mount(root, ctx, cfg) {
    cfg = cfg || {};
    const game = ctx.game;
    const min = Math.max(2, cfg.min || (game.players && game.players.min) || 2);
    const max = Math.max(min, Math.min(8, cfg.max || (game.players && game.players.max) || 6));
    const crewLabel = cfg.crewLabel || T('Players', 'Spelers');
    const startLabel = cfg.startLabel || T('Start game', 'Start spel');
    const scanBtnId = cfg.scanBtnId || 'rm-scan';
    const playerClass = cfg.playerClass || '';
    const optsDef = Array.isArray(cfg.options) ? cfg.options : [];
    const wrap = h('div', { class: 'rm' + (cfg.className ? ' ' + cfg.className : '') });
    root.appendChild(wrap);

    let room = null;
    let inGame = false;
    let addFlow = null; // { offer, box }
    let pendingGuestNearby = null; // { cancel }
    let awake = null;
    let disposed = false;

    const sleep = () => { if (awake) { awake(); awake = null; } };
    const stayAwake = () => { sleep(); awake = App.qr.keepAwake(); };
    const put = (el, ...kids) => { el.replaceChildren(); App.append(el, kids); };

    function readOptions() {
      if (cfg.getOptions) return Object.assign({}, cfg.getOptions(ctx));
      const out = {};
      optsDef.forEach((o) => { out[o.key] = ctx.setting(o.key, o.def); });
      return out;
    }

    function stopGameView() {
      if (!inGame) return;
      inGame = false;
      if (cfg.onStop) { try { cfg.onStop(); } catch (e) { console.error(e); } }
    }

    function closeAll() {
      sleep();
      stopGameView();
      if (addFlow) { try { addFlow.offer.cancel(); } catch (_e) {} addFlow = null; }
      if (pendingGuestNearby) { try { pendingGuestNearby.cancel(); } catch (_e) {} pendingGuestNearby = null; }
      if (room) { const r = room; room = null; try { r.close(); } catch (_e) {} }
    }

    ctx.cleanup(() => { disposed = true; closeAll(); });
    ctx.on(window, 'pagehide', closeAll);

    /* ---------- Start screen ---------- */
    function renderStart() {
      if (disposed) return;
      inGame = false;
      const online = App.online && App.online.enabled();
      const hero = cfg.hero
        ? (typeof cfg.hero === 'function' ? cfg.hero() : cfg.hero)
        : h('div', { class: 'rm-hero' },
          App.shell.gameIcon ? App.shell.gameIcon(game) : null,
          h('div', null,
            h('b', null, cfg.title || game.name),
            h('p', null, cfg.subtitle || T(`${min} to ${max} players, each on their own device. Play Nearby without internet or Online with a room code.`, `${min} tot ${max} spelers, ieder op een eigen toestel. Speel Dichtbij zonder internet of Online met een kamercode.`))));

      const codeInput = h('input', {
        class: 'input',
        placeholder: T('Room code', 'Kamercode'),
        inputmode: 'numeric',
        maxlength: 6,
        'aria-label': T('Room code', 'Kamercode'),
      });
      const doJoinCode = async () => {
        const parsed = parseJoinCode(codeInput.value);
        if (!parsed || parsed.kind !== 'online-code') return App.toast(T('Enter the room code', 'Vul de kamercode in'));
        await joinOnlineByCode(parsed.code);
      };
      codeInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') doJoinCode(); });

      put(wrap,
        hero,
        h('div', { class: 'rm-sec' },
          h('h3', null, T('Host a game', 'Start een spel')),
          h('div', { class: 'rm-two' },
            h('button', { class: 'btn primary lg', type: 'button', onclick: () => startHost('nearby') }, icon('wifi'), T('Nearby', 'Dichtbij')),
            h('button', { class: 'btn lg', type: 'button', disabled: !online, title: online ? null : T('Not connected', 'Niet verbonden'), onclick: () => startHost('online') }, icon('globe'), 'Online')),
          h('p', { class: 'rm-note' }, T('Nearby works without internet: every player scans a QR code. Online: everyone enters a room code or scans the QR.', 'Dichtbij werkt zonder internet: elke speler scant een QR-code. Online: iedereen vult een kamercode in of scant de QR.'))),
        h('div', { class: 'rm-sec' },
          h('h3', null, T('Join a game', 'Doe mee')),
          h('div', { class: 'rm-joinrow' },
            h('button', { class: 'btn', type: 'button', onclick: scanToJoin }, icon('scan'), T('Scan code', 'Scan code')),
            online ? h('div', { class: 'rm-join' }, codeInput, h('button', { class: 'btn primary', type: 'button', onclick: doJoinCode }, T('Join', 'Doe mee'))) : null)),
        !online || !navigator.onLine ? airplaneHelp(game, !navigator.onLine, closeAll) : null);
    }

    /* ---------- Host flow ---------- */
    async function startHost(via) {
      closeAll();
      if (via === 'nearby') {
        if (!App.net.supported()) {
          App.toast(T("This browser doesn't support direct connections between devices.", 'Deze browser ondersteunt geen rechtstreekse verbindingen tussen toestellen.'));
          return renderStart();
        }
        room = hostNearby(game, { min, max, options: readOptions() });
      } else {
        put(wrap, h('div', { class: 'rm-sec' }, h('p', { class: 'rm-note' }, T('Creating room…', 'Kamer maken…'))));
        try {
          room = await hostOnline(game, { min, max, options: readOptions() });
        } catch (e) {
          App.toast(onlineError(e));
          return renderStart();
        }
        if (disposed) { room.close(); return; }
      }
      wireRoom(room);
      renderHostLobby();
    }

    function wireRoom(r) {
      r.onPlayers(() => {
        if (disposed || r !== room || inGame) return;
        if (r.host) renderHostLobby(); else renderGuestWaiting();
      });
      r.onLobby(() => {
        if (disposed || r !== room || inGame) return;
        if (r.host) renderHostLobby(); else renderGuestWaiting();
      });
      r.onBack(() => {
        if (disposed || r !== room) return;
        stopGameView();
        ctx.finishedReset && ctx.finishedReset();
        if (r.host) renderHostLobby(); else renderGuestWaiting();
      });
      r.onStart((info) => {
        if (disposed || r !== room) return;
        sleep();
        if (addFlow) { try { addFlow.offer.cancel(); } catch (_e) {} addFlow = null; }
        enterGame(r, info);
      });
      r.onLeave((p) => {
        if (disposed || r !== room || inGame) return;
        App.toast(p.name + T(' left', ' is weg'));
      });
      r.onStatus((st) => {
        if (disposed || r !== room) return;
        const bar = wrap.querySelector('.rm-conn-warn');
        if (bar) bar.hidden = st !== 'reconnecting';
      });
      r.onClose((reason) => {
        if (disposed || r !== room) return;
        room = null;
        sleep();
        if (reason === 'local') return;
        if (reason === 'full') App.toast(T('This game is full or has already started', 'Dit spel is vol of al begonnen'));
        else if (reason === 'kicked') App.toast(T('You were removed from the room', 'Je bent uit de kamer verwijderd'));
        else if (!r.host) {
          if (inGame && cfg.onHostLeave && cfg.onHostLeave() === true) return;
          App.toast(T('The host left the game', 'De host heeft het spel verlaten'), 3000);
        } else {
          App.toast(T('Lost connection to the server', 'Verbinding met de server is weg'));
        }
        stopGameView();
        renderStart();
      });
    }

    function renderHostLobby() {
      if (disposed || !room || !room.host || inGame) return;
      const players = room.players;
      const count = players.length;
      const roster = h('div', { class: 'rm-crew' }, players.map((p) => playerRow(p, {
        playerClass,
        onKick: (pl) => room && room.kick(pl.seat),
      })));

      const connectBlock = room.via === 'nearby'
        ? h('div', { class: 'rm-add' }, addFlow && addFlow.box
          ? addFlow.box
          : h('button', { class: 'btn block', type: 'button', disabled: count >= max, onclick: startAddNearby }, icon('plus'), T('Add a player', 'Speler toevoegen')))
        : onlineCodeCard(room.code, game.name, cfg.shareText && cfg.shareText(room.code));

      let optSec = null;
      const updateOpts = (next) => {
        if (room) room.setOptions(next || readOptions());
        renderHostLobby();
      };
      if (cfg.renderOptions) {
        optSec = cfg.renderOptions(ctx, room, updateOpts);
      } else if (optsDef.length) {
        const controls = optsDef.map((o) => ctx.choice(o.choices, ctx.setting(o.key, o.def), (v) => {
          ctx.setSetting(o.key, v);
          updateOpts(readOptions());
        }, o.label));
        const note = cfg.lobbyNote ? cfg.lobbyNote(readOptions(), players) : null;
        optSec = h('div', { class: 'rm-sec' },
          h('h3', null, cfg.optionsTitle || T('Settings', 'Instellingen')),
          h('div', { class: 'g-row' }, controls),
          note ? h('p', { class: 'rm-note' }, note) : null);
      }

      const canStart = count >= min;
      const doStart = () => {
        if (!room || !canStart) return;
        const extra = cfg.beforeStart ? cfg.beforeStart(room) : { options: readOptions() };
        if (extra === false) return;
        room.start(extra || { options: readOptions() });
      };

      put(wrap,
        h('div', { class: 'rm-conn-warn', role: 'status', hidden: room.status !== 'reconnecting' }, T('Reconnecting…', 'Opnieuw verbinden…')),
        h('div', { class: 'rm-sec' },
          h('h3', null, `${crewLabel} (${count} ${T('of', 'van')} ${max})`),
          roster,
          connectBlock),
        optSec,
        h('button', { class: 'btn primary block lg', type: 'button', disabled: !canStart, onclick: doStart },
          icon('play'),
          canStart ? startLabel : T('Waiting for players…', 'Wachten op spelers…')),
        h('button', { class: 'btn block', type: 'button', onclick: () => { closeAll(); renderStart(); } }, T('Cancel', 'Annuleren')));
    }

    async function startAddNearby() {
      if (!room || !room.host || room.via !== 'nearby') return;
      let offer;
      try {
        offer = await room.createNearbyOffer();
      } catch (e) {
        return App.toast(e && e.message ? e.message : T('Could not create code', 'Code maken mislukt'));
      }
      if (!offer || disposed) return;
      stayAwake();
      const status = h('p', { class: 'rm-note' }, T('Let the new player scan this code, then scan the code on their screen.', 'Laat de nieuwe speler deze code scannen en scan daarna de code op hun scherm.'));
      const scanReply = async () => {
        const scanned = await App.qr.scan({ title: T('Scan the reply', 'Scan het antwoord') });
        if (!scanned || disposed) return;
        status.textContent = T('Connecting…', 'Verbinden…');
        try {
          await offer.accept(scanned);
          addFlow = null;
          sleep();
          renderHostLobby();
        } catch (e) {
          status.textContent = (e && e.message) || T('Could not connect', 'Verbinden mislukt');
          App.toast(status.textContent);
        }
      };
      addFlow = {
        offer,
        box: h('div', { class: 'rm-qr' },
          h('div', { class: 'qr-box', html: App.qr.svg(offer.code, 4) || '' }),
          offer.noNetwork ? noNetworkBox(game, closeAll) : status,
          h('div', { class: 'rm-two' },
            h('button', { class: 'btn', type: 'button', onclick: () => App.share({ text: offer.code }) }, icon('copy'), T('Copy code', 'Kopieer code')),
            h('button', { class: 'btn primary', type: 'button', id: scanBtnId, onclick: scanReply }, icon('scan'), T('Scan reply', 'Scan antwoord'))),
          h('button', { class: 'btn sm ghost', type: 'button', onclick: () => { offer.cancel(); addFlow = null; sleep(); renderHostLobby(); } }, T('Cancel', 'Annuleren'))),
      };
      renderHostLobby();
    }

    /* ---------- Guest flow ---------- */
    async function scanToJoin() {
      if (App.net.supported()) App.net.webrtc.warm();
      const raw = await App.qr.scan({ title: T("Scan the host's code", 'Scan de code van de host') });
      if (!raw) { App.net.webrtc.cool(); return; }
      const parsed = parseJoinCode(raw);
      if (parsed && parsed.kind === 'online-code') {
        App.net.webrtc.cool();
        if (!App.online || !App.online.enabled()) return App.toast(T('Online play is not available while offline', 'Online spelen werkt niet zonder internet'));
        return joinOnlineByCode(parsed.code);
      }
      if (!App.net.supported()) return App.toast(T("This browser doesn't support direct connections between devices.", 'Deze browser ondersteunt geen rechtstreekse verbindingen tussen toestellen.'));
      const me = App.profile.active();
      let j;
      try {
        j = await App.net.webrtc.join(raw, { n: cleanName(me.name), a: cleanAvatar(me.avatar), c: me.color, g: game.id });
      } catch (e) {
        return App.toast((e && e.message) || T('This is not a valid code', 'Dit is geen geldige code'));
      }
      if (j.meta && j.meta.g && j.meta.g !== game.id) {
        const other = App.byId[j.meta.g];
        if (other && other.multiplayer) {
          setPending({ gameId: other.id, nearby: j });
          return App.shell.go('#/' + other.id);
        }
        j.cancel();
        return App.toast(T('This code is for another game', 'Deze code is voor een ander spel'));
      }
      await enterGuestNearby(j);
    }

    async function enterGuestNearby(j) {
      closeAll();
      pendingGuestNearby = { cancel: j.cancel };
      stayAwake();
      const hostName = cleanName(j.meta && j.meta.n);
      put(wrap,
        h('div', { class: 'rm-sec' },
          h('h3', null, T(`Let ${hostName} scan this code`, `Laat ${hostName} deze code scannen`)),
          h('div', { class: 'qr-box big', html: App.qr.svg(j.code, 4) || '' }),
          h('button', { class: 'btn sm', type: 'button', style: { alignSelf: 'center' }, onclick: () => App.share({ text: j.code }) }, icon('copy'), T('Copy code', 'Kopieer code')),
          j.noNetwork ? noNetworkBox(game, closeAll) : h('p', { class: 'rm-note', style: { textAlign: 'center' } }, T('Waiting for ', 'Wachten op ') + hostName + '…')),
        h('button', { class: 'btn block', type: 'button', onclick: () => { closeAll(); renderStart(); } }, T('Cancel', 'Annuleren')));
      let t;
      try {
        t = await j.ready;
      } catch (e) {
        pendingGuestNearby = null;
        sleep();
        if (!disposed) {
          App.toast((e && e.message) || T('Could not connect', 'Verbinden mislukt'));
          renderStart();
        }
        return;
      }
      if (disposed || !pendingGuestNearby) { t.close(); return; }
      pendingGuestNearby = null;
      sleep();
      room = attachNearbyGuest(j.meta, t);
      wireRoom(room);
      App.sfx.good();
      renderGuestWaiting();
    }

    async function joinOnlineByCode(code) {
      try {
        const res = await App.online.party.join(code);
        if (res.info && res.info.game && res.info.game !== game.id) {
          const other = App.byId[res.info.game];
          if (other && other.multiplayer) {
            setPending({ gameId: other.id, online: res });
            return App.shell.go('#/' + other.id);
          }
          res.transport.close();
          return App.toast(T('This room is for another game', 'Deze kamer is voor een ander spel'));
        }
        enterGuestOnline(res);
      } catch (e) {
        App.toast(onlineError(e));
      }
    }

    function enterGuestOnline(res) {
      closeAll();
      room = createGuestRoom('online', res.info);
      room._attachOnline(res.transport);
      wireRoom(room);
      renderGuestWaiting();
    }

    function renderGuestWaiting() {
      if (disposed || !room || room.host || inGame) return;
      const players = room.players;
      const opts = room.options;
      let summary = null;
      if (cfg.renderGuestSummary) {
        summary = cfg.renderGuestSummary(opts, players, room);
      } else if (optsDef.length) {
        const parts = optsDef.map((o) => {
          const v = o.key in opts ? opts[o.key] : o.def;
          const found = o.choices.find((c) => (Array.isArray(c) ? c[0] : c) === v);
          return (o.label ? o.label + ': ' : '') + (found ? (Array.isArray(found) ? found[1] : found) : v);
        });
        summary = h('p', { class: 'rm-note' }, parts.join(' · '));
      }

      put(wrap,
        h('div', { class: 'rm-conn-warn', role: 'status', hidden: room.status !== 'reconnecting' }, T('Reconnecting…', 'Opnieuw verbinden…')),
        h('div', { class: 'rm-sec' },
          h('h3', null, T('Connected', 'Verbonden')),
          h('p', { class: 'rm-note' }, T(`Waiting for ${room.hostName} to start the game…`, `Wachten tot ${room.hostName} het spel start…`)),
          h('div', { class: 'rm-crew' }, players.map((p) => playerRow(p, { playerClass }))),
          summary),
        h('button', { class: 'btn block', type: 'button', onclick: () => { closeAll(); renderStart(); } }, T('Leave', 'Verlaten')));
    }

    /* ---------- In-game view ---------- */
    function enterGame(r, startInfo) {
      document.querySelectorAll('.modal-bg').forEach((m) => m.remove());
      ctx.finishedReset && ctx.finishedReset();
      inGame = true;
      const connBar = h('div', { class: 'rm-conn-warn', role: 'status', hidden: r.status !== 'reconnecting' }, T('Reconnecting…', 'Opnieuw verbinden…'));
      const stage = h('div', { class: 'rm-stage' });
      put(wrap, connBar, stage);
      if (cfg.onStart) cfg.onStart(r, stage, startInfo);
    }

    /* ---------- Entry point: pending join, pre-connected room, direct host, or start screen ---------- */
    const pend = takePending(game.id);
    if (pend) {
      if (pend.room) {
        room = pend.room;
        wireRoom(room);
        if (room.started) enterGame(room, { seed: room.seed, options: room.options, seat: room.seat, players: room.players, private: null, data: null });
        else if (room.host) renderHostLobby();
        else renderGuestWaiting();
      } else if (pend.online) {
        enterGuestOnline(pend.online);
      } else if (pend.nearby) {
        enterGuestNearby(pend.nearby);
      } else {
        renderStart();
      }
    } else if (ctx.session && ctx.session.room) {
      room = ctx.session.room;
      wireRoom(room);
      enterGame(room, { seed: room.seed, options: room.options, seat: room.seat, players: room.players, private: null, data: null });
    } else if (ctx.session && ctx.session.hostVia) {
      startHost(ctx.session.hostVia);
    } else {
      renderStart();
    }

    return {
      get room() { return room; },
      showStart() { closeAll(); renderStart(); },
      showLobby() {
        stopGameView();
        if (!room) return renderStart();
        if (room.host) room.returnToLobby();
        else renderGuestWaiting();
      },
      close: closeAll,
    };
  }

  App.room = {
    SEAT_TOKENS,
    PALETTE,
    hostNearby,
    attachNearbyGuest,
    hostOnline,
    joinOnline,
    fromLegacy,
    loopback,
    parseJoinCode,
    onlineError,
    setPending,
    takePending,
    airplaneHelp,
    noNetworkBox,
    onlineCodeCard,
    playerRow,
    mount,
  };
})(window.App);
