/* Per-environment configuration. The Data API key below is a public (publishable) key:
   it only grants access to the sk_* functions that were deliberately made public. Never put a secret key here. */
window.App = window.App || {};
App.config = {
  // Infaris Auth (Guard Hosting), project "playdeck": optional sign-in to keep your progress in the cloud.
  // Uses the same public key as online. Empty = no account or cloud features in the app.
  cloud: { auth: 'https://hosting-api.infaris.com/auth/v1/ap_aezz4yyvolxeh8b4r1qo' },
  online: { url: 'https://infaris-data-fsn1-2.app.infaris.com/o4soznfkv2o38raj1awz/rest/v1', key: 'ifr_pk_ap_aezz4yyvolxeh8b4r1qo_3QRM8YmAQoJDWg6j3US1EWrwBJoRUW1P',
    // public VAPID key for push notifications (server/functions/turn-push); the private key lives only on Hosting
    vapid: 'BFJhKisAPnDBtGPi63pMJ1xKGfNoyCEiyulpKkYzcMCcIvGE-cBqRiETAzmCnl5sxsX2S-0L912YjdoJjF0ACPk',
    // Realtime of the same database (js/core/realtime.js): news arrives right away instead of at the next poll.
    // From `infaris-guard hosting db realtime <db> --json` (websocketUrl). false = polling only.
    realtime: 'wss://infaris-realtime-fsn1-2.app.infaris.com/rt_voq7wqru4j9kdmaz6kmj/realtime/v1/websocket' },
  // "Share an idea" and "Report a bug" post here: the public function server/functions/feedback mails them
  // to the team in the Playdeck look. Public address, no secret. Empty = those tiles link to GitHub issues instead.
  feedback: { form: 'https://fn-feedback-9e2d01.infaris.app/' },
  // Build with AI: the public function server/functions/game-builder (it holds the AI keys, the app never does).
  // Empty = the screens show that building with AI isn't available. The address is also in connect-src of the
  // Content-Security-Policy in index.html.
  builder: { url: 'https://fn-game-builder-9e2d01.infaris.app/' },
  // Community games (game packs, docs/game-packs.md): players may install games that are not part of Playdeck; they
  // run isolated in pack.html. false = the feature is off entirely (no home section, no install, no ?pack= links).
  packs: true,
};
