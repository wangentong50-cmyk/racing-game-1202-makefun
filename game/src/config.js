// Sunset GP — static tuning: canvas, tracks, cars and race rules.
// One file, one job: every number the rest of the game reads lives here.

export const VIEW = { width: 1280, height: 720 };
export const STEP = 1 / 60;
export const RACE_LAPS = 3;
export const FIELD_SIZE = 6; // player + 5 rivals

// World units are roughly pixels at zoom 1. The camera zooms out to ~0.6.
export const TRACK = {
  halfWidth: 62, // asphalt half-width
  kerb: 10, // red/white kerb band outside the asphalt
  wallMargin: 26, // how far past the kerb a car may run before the wall stops it
  sampleStep: 14, // metres between spline samples along the centreline
};

// Three circuits, each a loop of control points (x, y) around a 1700x1080 world.
// The shape is the track's identity: ring, hairpins, serpent.
export const TRACKS = [
  {
    id: 'sunset-ring',
    name: 'SUNSET RING',
    tag: 'Fast · flowing · forgiving',
    difficulty: 1,
    sky: ['#2b1a4e', '#c94b6d', '#ff9a52'],
    grass: ['#2e6b34', '#35823c'],
    points: [
      [850, 180], [1180, 190], [1420, 300], [1500, 520], [1420, 760],
      [1180, 900], [850, 920], [520, 900], [280, 760], [200, 520],
      [280, 300], [520, 190],
    ],
  },
  {
    id: 'harbor-hairpins',
    name: 'HARBOR HAIRPINS',
    tag: 'Tight · technical · brake late',
    difficulty: 2,
    sky: ['#0d2b45', '#1b6a8a', '#f2a541'],
    grass: ['#275d3a', '#2f7046'],
    points: [
      [850, 170], [1150, 200], [1380, 320], [1300, 520], [1520, 640],
      [1440, 880], [1080, 940], [980, 720], [700, 900], [360, 860],
      [220, 640], [420, 480], [300, 280], [560, 170],
    ],
  },
  {
    id: 'alpine-serpent',
    name: 'ALPINE SERPENT',
    tag: 'S-curves · long straight · flat out',
    difficulty: 3,
    sky: ['#12233d', '#3d6a8a', '#e8d27a'],
    grass: ['#2a5c31', '#336b3a'],
    points: [
      [300, 200], [700, 150], [1050, 210], [1350, 180], [1520, 330],
      [1330, 470], [1480, 640], [1240, 760], [980, 620], [760, 780],
      [480, 900], [230, 800], [330, 580], [180, 380],
    ],
  },
];

// Three cars, told apart by silhouette, colour and handling — not just paint.
export const CARS = [
  {
    id: 'comet-gt',
    name: 'COMET GT',
    tag: 'Balanced all-rounder',
    color: '#ff3b30', dark: '#a3120b', accent: '#ffd60a',
    topSpeed: 230, accel: 150, grip: 2.9, brake: 230, drift: 1.0,
    shape: 'gt', // long nose, rear wing
  },
  {
    id: 'falcon-s',
    name: 'FALCON S',
    tag: 'Top speed · loose tail',
    color: '#0a84ff', dark: '#073a75', accent: '#64d2ff',
    topSpeed: 255, accel: 135, grip: 2.45, brake: 210, drift: 1.25,
    shape: 'dart', // wedge nose, low wing
  },
  {
    id: 'badger-rally',
    name: 'BADGER RALLY',
    tag: 'Grip · punch out of corners',
    color: '#ffd60a', dark: '#8a6d00', accent: '#30d158',
    topSpeed: 210, accel: 180, grip: 3.35, brake: 250, drift: 0.8,
    shape: 'rally', // short, tall, roof scoop
  },
];

// The rival field: name, colour, car and a driving style (0 cautious … 1 wild).
export const RIVALS = [
  { name: 'VEX', color: '#bf5af2', car: 1, style: 0.72 },
  { name: 'NOVA', color: '#ff9f0a', car: 0, style: 0.55 },
  { name: 'ORION', color: '#30d158', car: 2, style: 0.62 },
  { name: 'MIRA', color: '#64d2ff', car: 1, style: 0.48 },
  { name: 'JUNO', color: '#ff375f', car: 2, style: 0.80 },
];

export const PLAYER_NAME = 'YOU';
