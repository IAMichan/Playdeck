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
     room.close()                leave/close cleanly
   Social play (js/core/social.js, docs/multiplayer.md):
     room.tv                     true when the host is a big screen that holds no seat (seats are 0..N-1 phones)
     room.spectator              true on a device that only watches (seat -1, cannot act)
     room.spectators             number of devices watching; room.onSpectators(fn(count))
     room.spectatorsAllowed      host: room.setSpectatorsAllowed(bool); a refused spectator closes with 'nospec'
     room.setSnapshot(fn)        host: fn() → JSON state a spectator who joins mid-round gets as startInfo.snapshot
     room.sendSocial(d)          reactions etc. (envelope 'sx'); room.onSocial(fn(d, fromSeat)). Games never see these */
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

  function formatPlayers(raw, mySeat, hostSeat) {
    const colors = assignColors(raw);
    const hs = hostSeat == null ? 0 : hostSeat; // -1: the host is a big screen without a seat
    return raw.map((p, i) => ({
      seat: i,
      id: p.id || 's' + i,
      name: cleanName(p.n),
      avatar: cleanAvatar(p.a),
      color: colors[i],
      seatColor: seatToken(i),
      host: i === hs,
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
    if (App.loadScript) App.loadScript('js/core/social.js'); // reactions and spectators (loaded while idle; now at the latest)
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
    // social play: a big-screen host holds no seat; spectators watch without a seat
    const tv = !!(cfg && cfg.tv);
    const base = tv ? 0 : 1; // seat of the first guest
    const specs = []; // [{ id, n, a, send, close }]
    let specAllowed = cfg && cfg.spectators != null ? cfg.spectators !== false : !App.store.get('social:nospec', false); // the setting of js/core/social.js, which may still be loading
    let snapshotFn = null;
    let startData = null;
    let onlineRoomId = null;

    const evMsg = emitter(true);
    const evPlayers = emitter(false);
    const evLobby = emitter(false);
    const evStart = emitter(true);
    const evBack = emitter(false);
    const evLeave = emitter(false);
    const evClose = emitter(false);
    const evStatus = emitter(false);
    const evRematch = emitter(false);
    const evSocial = emitter(false);
    const evSpecs = emitter(false);

    const rawList = () => (tv ? peers.slice() : [{ id: hostId, n: me.name, a: me.avatar, c: me.color, connected: true }].concat(peers));
    const mySeat = tv ? -1 : 0;
    let players = formatPlayers(rawList(), mySeat, mySeat);

    function refreshPlayers() {
      peers.forEach((p, i) => { p.seat = i + base; });
      players = formatPlayers(rawList(), mySeat, mySeat);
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

    // everything sent to all players also reaches the spectators (online: one broadcast reaches every member)
    function sendAll(env, exceptSeat) {
      if (closed) return;
      if (via === 'online' && onlineTransport) {
        if (exceptSeat == null) { onlineTransport.send(env, null); return; }
        peers.forEach((p) => { if (p.connected && p.seat !== exceptSeat) p.send(env); });
        specs.forEach((x) => x.send(env));
        return;
      }
      peers.forEach((p) => { if (p.connected && p.seat !== exceptSeat) p.send(env); });
      specs.forEach((x) => x.send(env));
    }

    const lobbyEnv = (type) => ({ _r: 1, t: type || 'lob', pl: compactPlayers(rawList()), o: options, tv: tv ? 1 : 0, sc: specs.length, sa: specAllowed ? 1 : 0 });
    function broadcastLobby(type) {
      sendAll(lobbyEnv(type));
      evLobby.emit({ players, options: Object.assign({}, options) });
    }

    /* ---------- spectators ---------- */
    function snapshot() {
      if (!snapshotFn) return null;
      try { const s = snapshotFn(); return s === undefined ? null : JSON.parse(JSON.stringify(s)); } catch (e) { console.warn('[Playdeck room] snapshot failed', e); return null; }
    }
    /** What a spectator needs to catch up: the lobby, or the running round with a snapshot of its state. */
    function specWelcome(x) {
      if (!started) { x.send(lobbyEnv('lob')); return; }
      x.send({ _r: 1, t: 'go', seed, o: options, pl: compactPlayers(rawList()), seat: -1, sp: 1, priv: null, data: startData, snap: snapshot(), tv: tv ? 1 : 0, sc: specs.length });
    }
    function specsChanged() {
      if (closed) return;
      sendAll({ _r: 1, t: 'spc', n: specs.length, sa: specAllowed ? 1 : 0 });
      evSpecs.emit(specs.length);
    }
    function addSpec(x) {
      const old = specs.findIndex((s) => s.id === x.id);
      if (old >= 0) specs.splice(old, 1, x); else specs.push(x);
      x.send({ _r: 1, t: 'me', id: x.id, seat: -1, sp: 1 });
      specWelcome(x);
      specsChanged();
    }
    function specGone(x) {
      const i = specs.indexOf(x);
      if (i < 0) return;
      specs.splice(i, 1);
      specsChanged();
    }
    function refuseSpec(x) {
      try { x.send({ _r: 1, t: 'nospec' }); } catch (_e) {}
      if (via === 'online') removeOnline(x.id);
      else { try { x.close && x.close(); } catch (_e) {} }
    }
    /** Online: end a member's place in the server room (kick, refused spectator); harmless when the server can't. */
    function removeOnline(id) {
      if (via !== 'online' || !onlineRoomId || !id || !App.online || !App.online.party.remove) return;
      App.online.party.remove(onlineRoomId, id).catch(() => {});
    }

    /** A reaction from a player: checked here (only known ids, rate-limited) and passed on to everyone else. */
    function handleSocial(fromSeat, key, d) {
      const clean = App.social && App.social.check ? App.social.check(d, 'room:' + key) : null;
      if (!clean) return;
      if (via !== 'online') sendAll({ _r: 1, t: 'sx', from: fromSeat, d: clean }, fromSeat);
      evSocial.emit(clean, fromSeat);
    }

    function handlePeerMessage(peer, env) {
      if (closed || !env || !env._r) return;
      if (env.t === 'bye') { peerGone(peer); return; }
      if (env.t === 'sx') { if (peer.connected) handleSocial(peer.seat, peer.id, env.d); return; }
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
        if (!tv && env.to === 0) {
          evMsg.emit(env.d, peer.seat, { kind: 'private' });
        } else if (via !== 'online' && env.to >= base) {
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
      via, host: true, min, max, tv, spectator: false,
      get seat() { return mySeat; },
      get players() { return players; },
      get me() { return tv ? null : players[0]; },
      get spectators() { return specs.length; },
      get spectatorsAllowed() { return specAllowed; },
      get seed() { return seed; },
      get options() { return Object.assign({}, options); },
      get code() { return code; },
      get started() { return started; },
      get closed() { return closed; },
      get status() { return status; },
      get gameId() { return game.id; },

      send(msg) {
        if (closed) return;
        sendAll({ _r: 1, t: 'b', from: mySeat, d: msg });
      },
      sendToHost() { /* already host */ },
      sendTo(seat, msg) {
        if (closed || seat === mySeat) return;
        const p = peers.find((x) => x.seat === seat && x.connected);
        if (p) p.send({ _r: 1, t: 'p', from: mySeat, d: msg });
      },
      setOptions(next) {
        options = Object.assign({}, next || {});
        if (!started && !closed) broadcastLobby('lob');
      },
      kick(seat) {
        if (closed || started || seat < base) return;
        const p = peers.find((x) => x.seat === seat);
        if (!p) return;
        try { p.send({ _r: 1, t: 'kick' }); p.close && p.close(); } catch (_e) {}
        removeOnline(p.id);
        peerGone(p, true);
      },
      /** Host: let devices watch (true) or not; turning it off sends the current spectators away. */
      setSpectatorsAllowed(on) {
        if (closed || specAllowed === !!on) return;
        specAllowed = !!on;
        if (!specAllowed) specs.splice(0).forEach(refuseSpec);
        specsChanged();
      },
      /** Host: fn() returns the round's state as JSON for a spectator who joins mid-round. */
      setSnapshot(fn) { snapshotFn = typeof fn === 'function' ? fn : null; },
      sendSocial(d) {
        if (closed || tv) return; // the big screen holds no seat
        const clean = App.social && App.social.check ? App.social.check(d, null) : null;
        if (clean) sendAll({ _r: 1, t: 'sx', from: mySeat, d: clean });
      },
      start(extra) {
        if (closed) return null;
        const connectedCount = base + peers.filter((p) => p.connected).length;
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
        startData = data;
        snapshotFn = null; // a new round: its game sets a new snapshot
        peers.forEach((p) => {
          p.send({ _r: 1, t: 'go', seed, o: options, pl, seat: p.seat, priv: privFor(p.seat), data, tv: tv ? 1 : 0, sc: specs.length });
        });
        specs.forEach((x) => x.send({ _r: 1, t: 'go', seed, o: options, pl, seat: -1, sp: 1, priv: null, data, tv: tv ? 1 : 0, sc: specs.length }));
        const startInfo = { seed, options: Object.assign({}, options), seat: mySeat, players, private: tv ? null : privFor(0), data, tv };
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
        sendAll({ _r: 1, t: 'rem', r, seed: s, from: mySeat, data: data === undefined ? null : data });
        evRematch.emit({ seed: s, round: r, fromSeat: 0, data: data === undefined ? null : data });
      },
      /** Nearby host: creates a WebRTC offer for adding the next player, or a spectator ({ spectator: true },
          also while a round is running). */
      async createNearbyOffer(opts) {
        const spectator = !!(opts && opts.spectator);
        if (via !== 'nearby') throw new Error('Not a Nearby room');
        if (spectator) {
          if (closed) throw new Error('Room closed');
          if (!specAllowed) throw new Error(T('Spectators are turned off', 'Toeschouwers staan uit'));
        } else {
          if (closed || started) throw new Error('Room already started');
          if (peers.length >= max - base) throw new Error(T('Room is full', 'Kamer is vol'));
        }
        cancelOffer();
        const offer = await App.net.webrtc.host(Object.assign({ n: cleanName(me.name), a: cleanAvatar(me.avatar), g: game.id, r: 1 }, spectator ? { sp: 1 } : null, tv ? { tv: 1 } : null));
        if (closed || (started && !spectator)) { offer.cancel(); return null; }
        pendingOffer = offer;
        return {
          code: offer.code,
          noNetwork: offer.noNetwork,
          spectator,
          cancel() { if (pendingOffer === offer) pendingOffer = null; offer.cancel(); },
          async accept(answerCode) {
            const t = await offer.accept(answerCode);
            if (pendingOffer === offer) pendingOffer = null;
            if (spectator) {
              if (closed || !specAllowed) {
                try { t.send({ _r: 1, t: 'nospec' }); t.close(); } catch (_e) {}
                throw new Error(T('Spectators are turned off', 'Toeschouwers staan uit'));
              }
              const x = { id: 'w' + (++peerSeq), n: cleanName(t.peer && t.peer.n), a: cleanAvatar(t.peer && t.peer.a), send: (m) => t.send(m), close: () => t.close() };
              t.onMessage((m) => { if (m && m._r && m.t === 'bye') specGone(x); });
              t.onClose(() => specGone(x));
              App.sfx.good();
              addSpec(x);
              return null;
            }
            if (closed || started || peers.length >= max - base) {
              try { t.send({ _r: 1, t: 'full' }); t.close(); } catch (_e) {}
              throw new Error(T('Room is full or already started', 'Kamer is vol of al begonnen'));
            }
            const p = {
              id: 'p' + (++peerSeq),
              seat: peers.length + base,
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
        onlineRoomId = r.info.room || null;
        refreshPlayers();
        r.transport.onMessage((m, from) => {
          if (closed || !m || !m._r) return;
          let p = peers.find((x) => x.id === from);
          const x = !p && specs.find((s) => s.id === from);
          if (m.t === 'hi' && m.sp && !p) {
            // a device that only watches: no seat, gets the lobby or the running round with a snapshot
            const spec = x || { id: from, n: cleanName(m.n), a: cleanAvatar(m.a), send: (e) => r.transport.send(e, from), close: null };
            if (!specAllowed) { refuseSpec(spec); return; }
            if (x) specWelcome(x); else addSpec(spec);
            return;
          }
          if (x) { if (m.t === 'bye') specGone(x); return; } // spectators cannot act
          if (m.t === 'hi') {
            if (p) {
              if (!started) r.transport.send(lobbyEnv('lob'), from);
              return;
            }
            if (started || peers.length >= max - base) {
              r.transport.send({ _r: 1, t: 'full', w: specAllowed ? 1 : 0 }, from);
              return;
            }
            p = {
              id: from,
              seat: peers.length + base,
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
      _addLoopSpec: addSpec,
      _specGone: (id) => { const x = specs.find((s) => s.id === id); if (x) specGone(x); },
      _onPeerMsg: handlePeerMessage,
      _onPeerGone: peerGone,
      onSocial: evSocial.on,
      onSpectators: evSpecs.on,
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
            peers.concat(specs).forEach((p) => { try { p.send({ _r: 1, t: 'bye' }); p.close && p.close(); } catch (_e) {} });
          }
        } catch (_e) {}
        setStatus('closed');
        evClose.emit('local');
      },
    };
    return room;
  }

  function createGuestRoom(via, info) {
    if (App.loadScript) App.loadScript('js/core/social.js'); // reactions and spectators (loaded while idle; now at the latest)
    const me = App.profile.active();
    let spectator = !!info.spectator; // watches only: no seat, cannot act
    let tv = !!info.tv; // the host is a big screen without a seat
    let specCount = 0, specAllowed = true;
    let seat = spectator ? -1 : info.seat != null ? info.seat : 1;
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
    let raw = [{ id: hostId, n: cleanName(info.hostName), a: cleanAvatar(info.hostAvatar), c: null, connected: true }]
      .concat(spectator ? [] : [{ id: myId, n: cleanName(me.name), a: cleanAvatar(me.avatar), c: me.color, connected: true }]);
    const hostSeat = () => (tv ? -1 : 0);
    let players = formatPlayers(raw, seat, hostSeat());

    const evMsg = emitter(true);
    const evPlayers = emitter(false);
    const evLobby = emitter(false);
    const evStart = emitter(true);
    const evBack = emitter(false);
    const evLeave = emitter(false);
    const evClose = emitter(false);
    const evStatus = emitter(false);
    const evRematch = emitter(false);
    const evSocial = emitter(false);
    const evSpecs = emitter(false);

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

    /** Social fields the host adds to lobby and start messages. */
    function readSocial(env) {
      if (env.tv != null) tv = !!env.tv;
      if (env.sa != null) specAllowed = !!env.sa;
      if (env.sc != null && env.sc !== specCount) { specCount = Math.max(0, env.sc | 0); evSpecs.emit(specCount); }
    }

    function updateFromRoster(pl, opts) {
      raw = expandPlayers(pl);
      const found = raw.findIndex((p) => p.id === myId);
      if (spectator) seat = -1;
      else if (found >= 0) seat = found;
      else if (seat >= raw.length) seat = Math.max(tv ? 0 : 1, raw.length - 1);
      if (opts) options = Object.assign({}, opts);
      players = formatPlayers(raw, seat, hostSeat());
      evPlayers.emit(players);
    }

    /** The seat a message came from. Online the server names the sender, so a claimed seat is never trusted:
        a member who is not a player (a spectator, a refused device) gets null and is ignored. */
    function senderSeat(env, senderId) {
      if (via === 'online' && senderId) {
        const i = players.findIndex((p) => p.id === senderId);
        if (i >= 0) return i;
        return senderId === hostId ? hostSeat() : null;
      }
      return env.from != null ? env.from : 0;
    }

    function handleIncoming(env, senderId) {
      if (closed || !env || !env._r) return;
      const fromHost = via !== 'online' || !senderId || senderId === hostId;
      if (env.t === 'me' && fromHost) {
        if (env.id) myId = env.id;
        if (env.sp) spectator = true;
        if (env.seat != null) seat = spectator ? -1 : env.seat;
        return;
      }
      if (env.t === 'spc' && fromHost) { readSocial({ sc: env.n, sa: env.sa }); return; }
      if (env.t === 'nospec' && fromHost) {
        stopHi();
        closed = true;
        try { closeTransportFn(); } catch (_e) {}
        setStatus('closed');
        evClose.emit('nospec');
        return;
      }
      if (env.t === 'sx') {
        const from = senderSeat(env, senderId);
        const clean = from != null && from >= 0 && App.social && App.social.check ? App.social.check(env.d, 'room:' + (senderId || 'seat' + from)) : null;
        if (clean) evSocial.emit(clean, from);
        return;
      }
      if (env.t === 'lob' && fromHost) {
        readSocial(env);
        stopHi();
        updateFromRoster(env.pl, env.o);
        evLobby.emit({ players, options: Object.assign({}, options) });
        return;
      }
      if (env.t === 'back' && fromHost) {
        stopHi();
        readSocial(env);
        started = false;
        updateFromRoster(env.pl, env.o);
        evBack.emit({ players, options: Object.assign({}, options) });
        evLobby.emit({ players, options: Object.assign({}, options) });
        return;
      }
      if (env.t === 'go' && fromHost) {
        stopHi();
        readSocial(env);
        if (env.sp) spectator = true;
        started = true;
        round = env.r || 0;
        seed = env.seed >>> 0;
        roundSeed = seed;
        seat = spectator ? -1 : env.seat != null ? env.seat : seat;
        if (env.o) options = Object.assign({}, env.o);
        raw = expandPlayers(env.pl);
        players = formatPlayers(raw, seat, hostSeat());
        evPlayers.emit(players);
        evStart.emit({ seed, options: Object.assign({}, options), seat, players, private: spectator ? null : env.priv || null, data: env.data !== undefined ? env.data : null, spectator, tv, snapshot: env.snap || null });
        return;
      }
      if (env.t === 'left' && fromHost) {
        if (raw[env.seat]) {
          raw[env.seat].connected = false;
          players = formatPlayers(raw, seat, hostSeat());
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
        const from = senderSeat(env, senderId);
        if (from == null) return;
        evMsg.emit(env.d, from, { kind: env.t === 'p' ? 'private' : 'broadcast' });
        return;
      }
      if (env.t === 'rem') {
        const from = senderSeat(env, senderId);
        if (from == null) return;
        const r = env.r != null ? env.r : round + 1;
        const s = env.seed != null ? env.seed >>> 0 : App.randomSeed();
        if (r > round || (r === round && s < roundSeed)) {
          round = r; roundSeed = s; seed = s;
          evRematch.emit({ seed: s, round: r, fromSeat: from, data: env.data });
        }
      }
    }

    const room = {
      via, host: false,
      hostName: cleanName(info.hostName),
      hostAvatar: cleanAvatar(info.hostAvatar),
      get tv() { return tv; },
      get spectator() { return spectator; },
      get spectators() { return specCount; },
      get spectatorsAllowed() { return specAllowed; },
      get seat() { return seat; },
      get players() { return players; },
      get me() { return spectator ? null : players[seat] || players[1]; },
      get seed() { return seed; },
      get options() { return Object.assign({}, options); },
      get code() { return code; },
      get started() { return started; },
      get closed() { return closed; },
      get status() { return status; },
      get gameId() { return info.game || null; },

      send(msg) {
        if (closed || spectator) return;
        sendBroadcastFn({ _r: 1, t: 'b', from: seat, d: msg });
      },
      sendToHost(msg) {
        if (closed || spectator) return;
        sendToHostFn({ _r: 1, t: 'h', from: seat, d: msg });
      },
      sendTo(targetSeat, msg) {
        if (closed || spectator || targetSeat === seat) return;
        sendToPeerFn(targetSeat, { _r: 1, t: 'p', from: seat, to: targetSeat, d: msg });
      },
      sendSocial(d) {
        if (closed || spectator) return;
        const clean = App.social && App.social.check ? App.social.check(d, null) : null;
        if (clean) sendBroadcastFn({ _r: 1, t: 'sx', from: seat, d: clean });
      },
      setSnapshot() { /* only the host's state counts */ },
      setSpectatorsAllowed() { /* host only */ },
      rematch(nextSeed, data) {
        if (closed || spectator) return;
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
          t.send(Object.assign({ _r: 1, t: 'hi', n: cleanName(me.name), a: cleanAvatar(me.avatar), c: me.color }, spectator ? { sp: 1 } : null), hostId);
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
      onSocial: evSocial.on,
      onSpectators: evSpecs.on,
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
      tv: false, spectator: false, spectators: 0, spectatorsAllowed: false,
      send(m) { if (!closed) net.send(m); },
      sendToHost(m) { if (!closed && !isHost) net.send(m); },
      sendTo(targetSeat, m) { if (!closed && targetSeat !== seat) net.send(m); },
      // reactions travel beside the game's messages (js/core/net.js), checked by js/core/social.js
      sendSocial(d) {
        const clean = !closed && net.sendSocial && App.social && App.social.check ? App.social.check(d, null) : null;
        if (clean) net.sendSocial(clean);
      },
      onSocial(fn) {
        if (!net.onSocial) return () => {};
        return net.onSocial((d) => { const clean = App.social && App.social.check ? App.social.check(d, 'legacy') : null; if (clean && !closed) fn(clean, 1 - seat); });
      },
      onSpectators: () => () => {},
      setSnapshot() {},
      setSpectatorsAllowed() {},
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

  /** Creates N (2..8) in-memory connected Room instances [host, guest1, ...] for instant tests and demos.
      opts.tv: the host is a big screen without a seat (N-1 player seats). opts.spectators: extra watching rooms,
      appended after the guests. */
  function loopback(count, opts) {
    const n = Math.max(2, Math.min(8, count || 2));
    const tv = !!(opts && opts.tv);
    const game = { id: (opts && opts.gameId) || 'test' };
    const names = (opts && opts.names) || ['Anna', 'Bram', 'Cleo', 'Daan', 'Eva', 'Finn', 'Gwen', 'Hugo'];
    const host = createHostRoom('loopback', game, { min: tv ? 1 : 2, max: tv ? n - 1 : n, options: opts && opts.options, tv, spectators: true });
    const guests = [];
    for (let i = 1; i < n; i++) {
      const id = 'loop-' + i;
      const g = createGuestRoom('loopback', { game: game.id, hostId: 'host', hostName: names[0], hostAvatar: '🦊', me: id, seat: tv ? i - 1 : i, tv, options: opts && opts.options });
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
    for (let i = 0; i < ((opts && opts.spectators) || 0); i++) {
      const w = createGuestRoom('loopback', { game: game.id, hostId: 'host', hostName: names[0], hostAvatar: '🦊', me: 'watch-' + i, spectator: true, tv, options: opts && opts.options });
      w._attachLoop((m) => queueMicrotask(() => { if (m && m.t === 'bye') host._specGone && host._specGone('watch-' + i); }), () => {});
      host._addLoopSpec({ id: 'watch-' + i, n: 'Watcher ' + (i + 1), a: '👀', send: (m) => queueMicrotask(() => w._deliver(JSON.parse(JSON.stringify(m)), 'host')), close: () => {} });
      guests.push(w);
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

  /** Joins an Online party room (pass either a 4-digit code or an existing `App.online.party.join` result).
      opts.spectator: join to watch, without a seat. */
  async function joinOnline(codeOrRes, opts) {
    const r = typeof codeOrRes === 'string' || typeof codeOrRes === 'number'
      ? await App.online.party.join(String(codeOrRes))
      : codeOrRes;
    const room = createGuestRoom('online', Object.assign({}, r.info, opts && opts.spectator ? { spectator: true } : null));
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
      spectator: !!(meta && meta.sp),
      tv: !!(meta && meta.tv),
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
      game && game.async ? h('p', { class: 'pg-note' }, T('A board game can also go from device to device via AirDrop or Quick Share, without any network: turn on "Take turns via AirDrop" in Settings.', 'Een bordspel kan ook van toestel naar toestel via AirDrop of Quick Share, zonder enig netwerk: zet "Om de beurt via AirDrop" aan in Instellingen.')) : null,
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
    let social = null; // reactions bar of the running round (js/core/social.js)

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
      if (social) { social.destroy(); social = null; }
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
      // multiplayer.nearbyOnly: a real-time game that only works over a direct connection, never through the server
      const nearbyOnly = !!(game.multiplayer && game.multiplayer.nearbyOnly);
      const online = !nearbyOnly && App.online && App.online.enabled();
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
          nearbyOnly
            ? h('button', { class: 'btn primary lg block', type: 'button', onclick: () => startHost('nearby') }, icon('wifi'), T('Nearby', 'Dichtbij'))
            : h('div', { class: 'rm-two' },
              h('button', { class: 'btn primary lg', type: 'button', onclick: () => startHost('nearby') }, icon('wifi'), T('Nearby', 'Dichtbij')),
              h('button', { class: 'btn lg', type: 'button', disabled: !online, title: online ? null : T('Not connected', 'Niet verbonden'), onclick: () => startHost('online') }, icon('globe'), 'Online')),
          h('p', { class: 'rm-note' }, nearbyOnly
            ? T('Works without internet: every player scans a QR code. Put the devices on the same Wi-Fi network, or let one start a hotspot.', 'Werkt zonder internet: elke speler scant een QR-code. Zet de toestellen op hetzelfde wifi-netwerk, of laat er één een hotspot maken.')
            : T('Nearby works without internet: every player scans a QR code. Online: everyone enters a room code or scans the QR.', 'Dichtbij werkt zonder internet: elke speler scant een QR-code. Online: iedereen vult een kamercode in of scant de QR.'))),
        h('div', { class: 'rm-sec' },
          h('h3', null, T('Join a game', 'Doe mee')),
          h('div', { class: 'rm-joinrow' },
            h('button', { class: 'btn', type: 'button', onclick: scanToJoin }, icon('scan'), T('Scan code', 'Scan code')),
            online ? h('div', { class: 'rm-join' }, codeInput, h('button', { class: 'btn primary', type: 'button', onclick: doJoinCode }, T('Join', 'Doe mee'))) : null)),
        !online || !App.link.up() ? airplaneHelp(game, !App.link.up(), closeAll) : null);
    }

    /* ---------- Host flow ---------- */
    async function startHost(via) {
      closeAll();
      if (game.multiplayer && game.multiplayer.nearbyOnly) via = 'nearby';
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
        else if (reason === 'nospec') App.toast(T('The host has turned spectators off', 'De host heeft toeschouwers uitgezet'));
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
          App.settingsCard(controls),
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
          connectBlock,
          App.social ? App.social.lobbyInfo(room) : null),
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
      // a spectator code: watching has its own screen (js/shell/tv.js)
      if (j.meta && j.meta.sp && App.shell.watchNearby) return App.shell.watchNearby(j);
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
          summary,
          App.social ? App.social.lobbyInfo(room) : null),
        h('button', { class: 'btn block', type: 'button', onclick: () => { closeAll(); renderStart(); } }, T('Leave', 'Verlaten')));
    }

    /* ---------- In-game view ---------- */
    function enterGame(r, startInfo) {
      document.querySelectorAll('.modal-bg').forEach((m) => m.remove());
      ctx.finishedReset && ctx.finishedReset();
      inGame = true;
      const connBar = h('div', { class: 'rm-conn-warn', role: 'status', hidden: r.status !== 'reconnecting' }, T('Reconnecting…', 'Opnieuw verbinden…'));
      const stage = h('div', { class: 'rm-stage' });
      if (social) social.destroy();
      social = App.social ? App.social.bar(r, { scope: wrap }) : null;
      put(wrap, connBar, social && social.el, stage);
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
