/* Per-environment configuration. The Data API key below is a public (publishable) key:
   it only grants access to the sk_* functions that were deliberately made public. Never put a secret key here. */
window.App = window.App || {};
App.config = {
  // Infaris Auth (Guard Hosting), project "playdeck": optional sign-in to keep your progress in the cloud.
  // Uses the same public key as online. Empty = no account or cloud features in the app.
  cloud: { auth: 'https://hosting-api.infaris.com/auth/v1/ap_aezz4yyvolxeh8b4r1qo' },
  online: { url: 'https://infaris-data-fsn1-2.app.infaris.com/o4soznfkv2o38raj1awz/rest/v1', key: 'ifr_pk_ap_aezz4yyvolxeh8b4r1qo_3QRM8YmAQoJDWg6j3US1EWrwBJoRUW1P',
    // public VAPID key for push notifications (server/functions/turn-push); the private key lives only on Hosting
    vapid: 'BGCkwv0ra6dswbboy9ka352RHPv77vpchu_1XJ2_AGyspAZwGUwIC_8R47jgsd7U61BLhkF2q-_QDOvyf3GDG9w' },
};
