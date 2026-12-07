/* Per-environment configuration. The Data API key below is a public (publishable) key:
   it only grants access to the sk_* functions that were deliberately made public. Never put a secret key here. */
window.App = window.App || {};
App.config = {
  // Infaris Auth (Guard Hosting), project "playdeck": optional sign-in to keep your progress in the cloud.
  // Uses the same public key as online. Empty = no account or cloud features in the app.
  cloud: { auth: 'https://hosting-api.infaris.com/auth/v1/ap_aezz4yyvolxeh8b4r1qo' },
  online: { url: 'https://infaris-data-fsn1-2.app.infaris.com/o4soznfkv2o38raj1awz/rest/v1', key: 'ifr_pk_ap_aezz4yyvolxeh8b4r1qo_3QRM8YmAQoJDWg6j3US1EWrwBJoRUW1P',
    // public VAPID key for push notifications (server/functions/turn-push); the private key lives only on Hosting
    vapid: 'BFJhKisAPnDBtGPi63pMJ1xKGfNoyCEiyulpKkYzcMCcIvGE-cBqRiETAzmCnl5sxsX2S-0L912YjdoJjF0ACPk' },
  // Form on Guard Hosting for "Share an idea" and "Report a bug": messages are stored there and mailed to the team.
  // Public action address, no secret. Empty = those tiles link to GitHub issues instead.
  feedback: { form: 'https://hosting-api.infaris.com/hooks/forms/0ku72lFUQTEApuZSdv8IEpEN' },
};
