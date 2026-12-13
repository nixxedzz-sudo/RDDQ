// ==========================================
// DADOS DO MUNDO - V0.5 (mapa maior e mais vivo)
// ==========================================

const WORLD = { width: 3000, height: 2100 };

const playerCabin = {
  id: 'player-cabin',
  kind: 'cabin',
  x: 700,
  y: 520,
  w: 164,
  h: 116,
  isPlayerHome: true,
  wallTop: '#9e6234',
  wallBot: '#7a4620',
  roofTop: '#8a4824',
  roofBot: '#542811',
  trim: '#4a2510',
  hasChimney: true,
  doorX: 700 + 164 / 2,
  doorY: 520 + 116 + 14
};

const worldBuildings = [
  playerCabin,
  { id: 'saloon', kind: 'saloon', x: 1500, y: 300, w: 224, h: 158, isPlayerHome: false },
  { id: 'general-store', kind: 'store', x: 1900, y: 390, w: 196, h: 132, isPlayerHome: false },
  { id: 'barn-stable', kind: 'barn', x: 380, y: 1350, w: 218, h: 148, isPlayerHome: false },
  { id: 'blacksmith', kind: 'blacksmith', x: 1250, y: 1420, w: 186, h: 124, isPlayerHome: false },
  { id: 'ranch-house', kind: 'ranch', x: 2150, y: 1380, w: 204, h: 126, isPlayerHome: false },
  { id: 'church', kind: 'church', x: 2450, y: 500, w: 150, h: 120, isPlayerHome: false }
];

const pond = { x: 1850, y: 1000, rx: 185, ry: 125 };
const campfire = { x: 955, y: 640 };

// Estradas como béziers cúbicas (usadas no bake e no minimapa => sempre iguais)
const roadCurves = [
  [[120, 880], [700, 830], [1200, 740], [1750, 650]],
  [[1750, 650], [2200, 580], [2600, 620], [2880, 560]],
  [[1300, 720], [1500, 600], [1800, 560], [2200, 570]],
  [[800, 810], [700, 1080], [620, 1350], [540, 1620]],
  [[620, 1450], [1150, 1560], [1700, 1590], [2300, 1540]],
  [[1520, 690], [1560, 790], [1600, 870], [1640, 930]],
  [[2300, 1540], [2450, 1650], [2560, 1750], [2650, 1830]]
];

const westernProps = [
  { kind: 'watertower', x: 1420, y: 520, r: 28 },
  { kind: 'well', x: 1180, y: 840, r: 24 },
  { kind: 'trough', x: 660, y: 1520, w: 54, h: 22 },
  { kind: 'wagon', x: 2400, y: 840, w: 66, h: 34 },
  { kind: 'signpost', x: 1460, y: 585, r: 10, label: 'SALOON' },
  { kind: 'signpost', x: 1560, y: 900, r: 10, label: 'OÁSIS' },
  { kind: 'signpost', x: 2330, y: 560, r: 10, label: 'IGREJA' },
  { kind: 'hay', x: 330, y: 1480, r: 18 },
  { kind: 'hay', x: 360, y: 1510, r: 16 },
  { kind: 'barrels', x: 1860, y: 540, r: 18 },
  { kind: 'barrels', x: 1500, y: 480, r: 16 },
  { kind: 'anvil', x: 1215, y: 1520, r: 14 },
  { kind: 'mine', x: 2650, y: 1830, r: 40 },
  { kind: 'arch', x: 450, y: 900, r: 46 },
  { kind: 'deadtree', x: 1050, y: 1050, r: 20 },
  { kind: 'deadtree', x: 2050, y: 1200, r: 20 },
  { kind: 'bones', x: 1350, y: 1150, r: 14 },
  { kind: 'grave', x: 2620, y: 560, r: 9 },
  { kind: 'grave', x: 2662, y: 585, r: 9 },
  { kind: 'grave', x: 2620, y: 622, r: 9 },
  { kind: 'grave', x: 2668, y: 648, r: 9 },
  { kind: 'grave', x: 2706, y: 560, r: 9 },
  { kind: 'lamp', x: 1470, y: 520, r: 8 },
  { kind: 'lamp', x: 1780, y: 560, r: 8 },
  { kind: 'lamp', x: 1860, y: 590, r: 8 },
  { kind: 'lamp', x: 2200, y: 560, r: 8 },
  { kind: 'lamp', x: 1240, y: 1560, r: 8 },
  { kind: 'lamp', x: 1520, y: 1575, r: 8 },
  { kind: 'lamp', x: 700, y: 700, r: 8 },
  { kind: 'lamp', x: 2520, y: 560, r: 8 }
];

const rockDefinitions = [
  { x: 480, y: 430, r: 30, variant: 'jagged', seed: 11 },
  { x: 1290, y: 400, r: 25, variant: 'flat', seed: 23 },
  { x: 1620, y: 880, r: 26, variant: 'twin', seed: 37 },
  { x: 2040, y: 900, r: 24, variant: 'spire', seed: 43 },
  { x: 620, y: 1080, r: 28, variant: 'spire', seed: 53 },
  { x: 1060, y: 980, r: 24, variant: 'flat', seed: 61 },
  { x: 2420, y: 660, r: 32, variant: 'jagged', seed: 71 },
  { x: 900, y: 1650, r: 30, variant: 'twin', seed: 83 },
  { x: 2620, y: 1120, r: 29, variant: 'spire', seed: 97 },
  { x: 1800, y: 1700, r: 27, variant: 'flat', seed: 109 },
  { x: 260, y: 700, r: 26, variant: 'twin', seed: 113 },
  { x: 2820, y: 900, r: 30, variant: 'jagged', seed: 127 },
  { x: 1450, y: 1180, r: 24, variant: 'spire', seed: 131 },
  { x: 350, y: 1850, r: 28, variant: 'flat', seed: 137 }
];

const cactusDefinitions = [
  { x: 400, y: 720, r: 16, variant: 'saguaro', seed: 101 },
  { x: 640, y: 360, r: 15, variant: 'barrel', seed: 107 },
  { x: 1140, y: 330, r: 17, variant: 'branched', seed: 113 },
  { x: 2260, y: 380, r: 15, variant: 'barrel', seed: 127 },
  { x: 2020, y: 1120, r: 17, variant: 'saguaro', seed: 131 },
  { x: 900, y: 1220, r: 15, variant: 'branched', seed: 137 },
  { x: 280, y: 1150, r: 16, variant: 'saguaro', seed: 149 },
  { x: 1480, y: 1060, r: 14, variant: 'barrel', seed: 157 },
  { x: 2620, y: 500, r: 17, variant: 'saguaro', seed: 163 },
  { x: 2680, y: 1540, r: 15, variant: 'barrel', seed: 173 },
  { x: 1600, y: 1680, r: 17, variant: 'branched', seed: 179 },
  { x: 250, y: 1740, r: 16, variant: 'saguaro', seed: 181 },
  { x: 1070, y: 1370, r: 14, variant: 'barrel', seed: 191 },
  { x: 2260, y: 1050, r: 16, variant: 'branched', seed: 193 },
  { x: 1750, y: 250, r: 15, variant: 'saguaro', seed: 197 },
  { x: 820, y: 1900, r: 16, variant: 'barrel', seed: 199 },
  { x: 2850, y: 1300, r: 17, variant: 'saguaro', seed: 211 },
  { x: 1300, y: 620, r: 14, variant: 'barrel', seed: 223 }
];

const duneDefinitions = [
  { x: 640, y: 660, rx: 360, ry: 200, rot: 0.2 },
  { x: 1850, y: 1000, rx: 380, ry: 250, rot: -0.15 },
  { x: 2300, y: 1150, rx: 400, ry: 250, rot: 0.12 },
  { x: 1180, y: 430, rx: 280, ry: 150, rot: -0.1 },
  { x: 500, y: 1150, rx: 260, ry: 160, rot: 0.25 },
  { x: 2000, y: 1550, rx: 300, ry: 170, rot: -0.2 },
  { x: 2700, y: 700, rx: 260, ry: 180, rot: 0.08 },
  { x: 900, y: 1800, rx: 320, ry: 160, rot: 0.05 }
];

const obstacles = [
  ...worldBuildings.map((b) => ({
    type: 'box',
    x: b.x + 10,
    y: b.y + Math.round(b.h * 0.36),
    w: b.w - 20,
    h: b.h - Math.round(b.h * 0.34)
  })),
  ...westernProps.map((p) => {
    if (p.w && p.h) {
      return { type: 'box', x: p.x - p.w / 2, y: p.y - p.h / 2, w: p.w, h: p.h };
    }
    if (p.kind === 'lamp' || p.kind === 'signpost') {
      return { type: 'circle', kind: p.kind, x: p.x, y: p.y, r: p.r * 0.8 };
    }
    return { type: 'circle', kind: p.kind, x: p.x, y: p.y, r: p.r * 0.85 };
  }),
  ...rockDefinitions.map((rk) => ({
    type: 'circle', kind: 'rock', x: rk.x, y: rk.y, r: rk.r * 0.88, variant: rk.variant, seed: rk.seed
  })),
  ...cactusDefinitions.map((ct) => ({
    type: 'circle', kind: 'cactus', x: ct.x, y: ct.y, r: ct.r * 0.92, variant: ct.variant, seed: ct.seed
  }))
];

// Detalhes de chão espalhados com RNG semeado (sem padrão de grade visível)
const groundDetails = (() => {
  let s = 1234567;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const out = [];
  for (let i = 0; i < 340; i++) {
    const roll = rnd();
    const type = roll < 0.24 ? 'pebble' : roll < 0.5 ? 'sanddot' : roll < 0.72 ? 'tuft' : roll < 0.86 ? 'bone' : 'crack';
    out.push({
      x: 70 + rnd() * (WORLD.width - 140),
      y: 70 + rnd() * (WORLD.height - 140),
      type,
      rot: rnd() * Math.PI * 2
    });
  }
  return out;
})();
