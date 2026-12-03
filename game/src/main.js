// Sunset GP — bootstrap and the game loop: menu keys, the fixed-step race,
// the event drain (sounds and particles) and the screenshot scenes (?shot=).
import { STEP, TRACKS, CARS } from './config.js';
import { Race, SCREEN_MENU, SCREEN_COUNTDOWN, SCREEN_RACE, SCREEN_RESULTS } from './race.js';
import { Renderer } from './render.js';
import { Input } from './input.js';
import { SoundBank } from './audio.js';
import { Particles } from './particles.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const params = new URLSearchParams(location.search);
const shot = params.get('shot');
const seedParam = Number(params.get('seed') || '1');
const seed = Number.isFinite(seedParam) ? seedParam : 1;
const trackParam = Number(params.get('track') || '0');
const carParam = Number(params.get('car') || '0');

const renderer = new Renderer(canvas);
const input = new Input();
const sounds = new SoundBank();
const particles = new Particles();

let race = new Race(trackParam % TRACKS.length, carParam % CARS.length, seed);
let shotMode = null;

if (shot) {
  shotMode = stageShot(shot, trackParam % TRACKS.length, carParam % CARS.length, seed);
  race = shotMode.race;
}

function newRace(sameSeed) {
  race = new Race(race.trackIndex, race.carIndex, sameSeed ? seed : (Date.now() % 100000) + 1);
}

function rearWheels(car) {
  const c = Math.cos(car.angle);
  const s = Math.sin(car.angle);
  const bx = car.x - c * 14;
  const by = car.y - s * 14;
  const px = -s; const py = c;
  return [
    { x: bx + px * 8, y: by + py * 8 },
    { x: bx - px * 8, y: by - py * 8 },
  ];
}

let prevSkidPos = new Map(); // car -> last rear-wheel points, for skid lines

/** Sounds and particles for one drained race event. */
function handleEvent(ev) {
  if (ev.type === 'beep') {
    sounds.countdown(ev.final);
  } else if (ev.type === 'lap') {
    if (ev.car.isPlayer) sounds.lapChime();
  } else if (ev.type === 'finish') {
    if (ev.car.isPlayer) sounds.fanfare();
  } else if (ev.type === 'scrape') {
    sounds.thud();
  } else if (ev.type === 'skid') {
    const wheels = rearWheels(ev.car);
    for (const wpt of wheels) particles.puff(wpt.x, wpt.y, 1);
  }
}

/** Skid marks: connect each skidding car's rear wheels frame to frame. */
function updateSkids() {
  for (const car of race.cars) {
    const wheels = rearWheels(car);
    const prev = prevSkidPos.get(car);
    if (car.skid > 0.4 && Math.abs(car.speed) > 60 && prev) {
      particles.skidLine(prev[0].x, prev[0].y, wheels[0].x, wheels[0].y);
      particles.skidLine(prev[1].x, prev[1].y, wheels[1].x, wheels[1].y);
    }
    prevSkidPos.set(car, wheels);
  }
}

function drainEvents() {
  const evs = race.events.splice(0, race.events.length);
  for (const ev of evs) handleEvent(ev);
}

function menuKeys() {
  if (input.wasPressed('1')) race = new Race(0, race.carIndex, seed);
  if (input.wasPressed('2')) race = new Race(1, race.carIndex, seed);
  if (input.wasPressed('3')) race = new Race(2, race.carIndex, seed);
  if (input.wasPressed('arrowleft') || input.wasPressed('a')) {
    race = new Race(race.trackIndex, (race.carIndex + CARS.length - 1) % CARS.length, seed);
  }
  if (input.wasPressed('arrowright') || input.wasPressed('d')) {
    race = new Race(race.trackIndex, (race.carIndex + 1) % CARS.length, seed);
  }
  if (input.wasPressed('enter') || input.wasPressed(' ')) {
    sounds.unlock();
    race.startRace();
  }
}

let acc = 0;
let last = performance.now();
let statusAt = 0;

function frame(now) {
  requestAnimationFrame(frame);
  let dt = Math.min(0.1, (now - last) / 1000);
  last = now;

  if (shotMode) {
    // Frozen frame: the staged scene, re-painted every frame.
    renderer.draw(race, particles, 0);
    return;
  }

  // Global keys.
  if (input.wasPressed('m')) sounds.muted = !sounds.muted;
  if (race.screen === SCREEN_MENU) menuKeys();
  if (input.wasPressed('p') && (race.screen === SCREEN_RACE || race.screen === SCREEN_COUNTDOWN)) {
    race.paused = !race.paused;
  }
  if (input.wasPressed('r') && race.screen !== SCREEN_MENU) {
    newRace(false);
  }
  if (input.wasPressed('escape') && race.screen !== SCREEN_MENU) {
    race = new Race(race.trackIndex, race.carIndex, seed);
  }

  if (!race.paused) {
    acc += dt;
    while (acc >= STEP) {
      race.step(STEP, input.drive(), sounds);
      acc -= STEP;
    }
    drainEvents();
    updateSkids();
    particles.step(dt);
    sounds.engineHum(
      Math.abs(race.player.speed) / race.player.spec.topSpeed,
      race.player.skid,
      race.screen === SCREEN_RACE,
    );
  }

  renderer.draw(race, particles, dt);

  if (now - statusAt > 1000) {
    statusAt = now;
    if (race.screen === SCREEN_RACE) {
      status.textContent = `Lap ${Math.max(1, race.player.lap)} of 3, position ${race.player.position} of ${race.cars.length}, ${Math.round(race.player.speedKmh)} kilometres per hour.`;
    } else if (race.screen === SCREEN_RESULTS) {
      status.textContent = 'Race over. Press R to race again.';
    } else {
      status.textContent = 'Sunset GP menu. Press Enter to start the race.';
    }
  }
  input.endFrame();
}

requestAnimationFrame(frame);
