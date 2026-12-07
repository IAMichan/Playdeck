/* Configuratie per omgeving. De Data API-sleutel hieronder is een publieke (publishable) sleutel:
   hij geeft alleen toegang tot de sk_*-functies die bewust openbaar zijn gemaakt. Nooit een secret key hier. */
window.App = window.App || {};
App.config = {
  // Infaris Auth (Guard Hosting), project "playdeck": optioneel inloggen om je voortgang in de cloud te bewaren.
  // Gebruikt dezelfde publieke sleutel als online. Leeg = geen account- en cloudfuncties in de app.
  cloud: { auth: 'https://hosting-api.infaris.com/auth/v1/ap_aezz4yyvolxeh8b4r1qo' },
  online: { url: 'https://infaris-data-fsn1-2.app.infaris.com/o4soznfkv2o38raj1awz/rest/v1', key: 'ifr_pk_ap_aezz4yyvolxeh8b4r1qo_3QRM8YmAQoJDWg6j3US1EWrwBJoRUW1P',
    // publieke VAPID-sleutel voor pushmeldingen (server/functions/beurtpush); de privésleutel staat alleen op Hosting
    vapid: 'BGCkwv0ra6dswbboy9ka352RHPv77vpchu_1XJ2_AGyspAZwGUwIC_8R47jgsd7U61BLhkF2q-_QDOvyf3GDG9w' },
};
