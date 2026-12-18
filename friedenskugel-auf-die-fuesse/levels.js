// =====================================================================
// Level-Definitionen für Friedenskugel – Auf die Füße!
//
// Pro Level:
//   name      : Anzeigename
//   start     : Start der Kugel { x, groundY } – groundY ist die
//               Oberkante des Bodens unter dem Startpunkt
//   platforms : [{ x, y, w, h }] – h > 40 = Erdreich mit Gras, sonst Balken
//   enemies   : [{ x, ground, sign, peacefulSign, img }]
//               ground = Oberkante der Plattform, auf der der Kopfsteher
//               steht; y ergibt sich daraus in game.js
//               img = optionaler Index in ASSET_FILES.arschlocher (Default 0)
//
// Neues Level einfach als weiteres Objekt an LEVELS anhängen.
// =====================================================================

const LEVELS = [
  {
    name: 'Die erste Begegnung',
    start: { x: 80, groundY: 470 },
    platforms: [
      { x: -400, y: 470, w: 3000, h: 200 },
      { x: 260,  y: 370, w: 180,  h: 20  },
      { x: 560,  y: 290, w: 180,  h: 20  },
      { x: 880,  y: 360, w: 160,  h: 20  },
      { x: 1130, y: 260, w: 200,  h: 20  },
      { x: 1420, y: 380, w: 170,  h: 20  },
      { x: 1700, y: 300, w: 190,  h: 20  },
      { x: 2000, y: 400, w: 260,  h: 20  },
    ],
    enemies: [
      { x: 420,  ground: 470, sign: 'KRIEG!',          peacefulSign: '☮ FRIEDEN',      img: 0 },
      { x: 700,  ground: 290, sign: 'ANTI-ABTREIBUNG', peacefulSign: '☮ FÜR FRAUEN',   img: 1 },
      { x: 950,  ground: 360, sign: 'KRIEG!',          peacefulSign: '☮ FRIEDEN',      img: 2 },
      { x: 1200, ground: 260, sign: 'ANTI-ABTREIBUNG', peacefulSign: '☮ FÜR FRAUEN',   img: 3 },
      { x: 1500, ground: 380, sign: 'KINDER EGAL',     peacefulSign: '☮ KINDER ZÄHLEN', img: 4 },
      { x: 1780, ground: 300, sign: 'PROFIT HEUTE',    peacefulSign: '☮ GEMEINWOHL',    img: 1 },
      { x: 2100, ground: 400, sign: 'KRIEG!',          peacefulSign: '☮ FRIEDEN',      img: 3 },
    ],
  },
  {
    name: 'Nochmal von vorn',
    start: { x: 60, groundY: 480 },
    platforms: [
      { x: -400, y: 480, w: 2200, h: 200 },
      { x: 300,  y: 390, w: 160,  h: 20  },
      { x: 620,  y: 300, w: 160,  h: 20  },
      { x: 940,  y: 390, w: 160,  h: 20  },
      { x: 1260, y: 290, w: 180,  h: 20  },
    ],
    enemies: [
      { x: 380,  ground: 480, sign: 'KRIEG!',       peacefulSign: '☮ FRIEDEN',      img: 2 },
      { x: 660,  ground: 300, sign: 'PROFIT HEUTE', peacefulSign: '☮ GEMEINWOHL',    img: 4 },
      { x: 1000, ground: 390, sign: 'KINDER EGAL',  peacefulSign: '☮ KINDER ZÄHLEN', img: 0 },
      { x: 1300, ground: 290, sign: 'KRIEG!',       peacefulSign: '☮ FRIEDEN',      img: 1 },
    ],
  },
];
