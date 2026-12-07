/* The list of games. This is the only place you edit to add a game.
   Each id refers to js/games/<id>.js. The order here is the order on the home screen.
   The loader (js/core/loader.js) and the service worker (sw.js) both read this list.
   New game? Use: node tools/new-game.mjs <id> "<Name>" <Category> */
self.PLAYDECK_GAMES = [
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
