/* De lijst met spellen. Dit is de enige plek die je aanpast om een spel toe te voegen.
   Elk id verwijst naar js/games/<id>.js. De volgorde hier is de volgorde op het startscherm.
   De loader (js/core/loader.js) en de service worker (sw.js) lezen allebei deze lijst.
   Nieuw spel? Gebruik: node tools/new-game.mjs <id> "<Naam>" <Categorie> */
self.SPEELKAMER_GAMES = [
  'moorddoku',
  'sudoku',
  'binairo',
  'nonogram',
  'codekraker',
  'lichtjes',
  'verdubbel',
  'mijnenveger',
  'schuif',
  'memory',
  'woordjacht',
  'galgje',
  'woordzoeker',
  'woordduel',
  'quiz',
  'slang',
  'steenbreker',
  'tafeltennis',
  'reeks',
  'reflex',
  'reactieduel',
  'bke',
  'vieropeenrij',
  'reversi',
  'kamertje',
  'zeeslag',
  'pesten',
  'solitaire',
];
