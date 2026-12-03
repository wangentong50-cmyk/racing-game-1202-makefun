// Sunset GP — the race itself: grid, countdown lights, laps, timing,
// positions and the results table. The physics lives in car.js; this file
// decides what a lap, a position and a finish mean.
import { RACE_LAPS, TRACKS, CARS, RIVALS, PLAYER_NAME, STEP } from './config.js';
import { Circuit } from './track.js';
import { Car, driveAI } from './car.js';
import { mulberry32 } from './rng.js';

export const SCREEN_MENU = 'menu';
export const SCREEN_COUNTDOWN = 'countdown';
export const SCREEN_RACE = 'race';
export const SCREEN_RESULTS = 'results';

const GRID_GAP = 46; // metres between grid rows
const COUNTDOWN_BEATS = [0, 1, 2, 3]; // lights at 0..2s, GO at 3s

export class Race {
  constructor(trackIndex = 0, carIndex = 0, seed = 1) {
    this.rng = mulberry32(seed * 7919 + 13);
    this.trackIndex = trackIndex;
    this.carIndex = carIndex;
    this.trackDef = TRACKS[trackIndex];
    this.circuit = new Circuit(this.trackDef, seed);
    this.cars = [];
    this.screen = SCREEN_MENU;
    this.countdown = 0;
    this.lastBeat = -1;
    this.time = 0;
    this.events = []; // {type, at} — consumed by main.js for sounds/banners
    this.message = null;
    this.messageUntil = 0;
    this.paused = false;
    this.lastSkidAt = -1;
    this.buildGrid(seed);
  }

  buildGrid(seed) {
    const rng = mulberry32(seed * 104729 + 7);
    const start = this.circuit.pointAt(0, -40);
    const angle = start.angle;
    const nx = Math.cos(angle + Math.PI / 2);
    const ny = Math.sin(angle + Math.PI / 2);
    const mk = (specIdx, color, name, isPlayer) => new Car(CARS[specIdx], color, name, isPlayer);
    const player = mk(this.carIndex, CARS[this.carIndex].color, PLAYER_NAME, true);
    const rivals = RIVALS.map((r, i) => {
      const c = mk(r.car, r.color, r.name, false);
      c.style = r.style;
      c.pace = 0.97 + rng() * 0.06;
      c.skill = 0.82 + r.style * 0.16;
      return c;
    });
    // Grid order: player last, so the opening is a fight through the field.
    const order = [...rivals, player];
    order.forEach((car, i) => {
      const row = Math.floor(i / 2);
      const col = i % 2 === 0 ? -1 : 1;
      const back = -row * GRID_GAP;
      const p = this.circuit.pointAt(0, back);
      const off = col * 30;
      car.reset(
        p.x + Math.cos(p.angle + Math.PI / 2) * off,
        p.y + Math.sin(p.angle + Math.PI / 2) * off,
        p.angle,
      );
      car.prevS = 0;
      car.lap = 0;
      car.progress = -row * GRID_GAP;
      car.hint = this.circuit.nearestIndex(car.x, car.y, 0);
      car.loc = this.circuit.locate(car.x, car.y, car.hint);
    });
    this.cars = order;
    this.player = player;
  }

  startRace() {
    this.screen = SCREEN_COUNTDOWN;
    this.countdown = 0;
    this.lastBeat = -1;
    this.time = 0;
    this.events.push({ type: 'countdown', at: 0 });
    for (const car of this.cars) {
      car.lap = 0; car.raceTime = 0; car.lastLap = null; car.bestLap = null;
      car.lapStart = 0; car.finished = false; car.finishTime = null;
      car.prevS = car.loc.s;
    }
  }

  banner(text, seconds = 2.2) {
    this.message = text;
    this.messageUntil = this.time + seconds;
  }

  /** Advance the race one fixed step. `drive` is the player's input. */
  step(dt, drive, sounds) {
    if (this.screen === SCREEN_COUNTDOWN) {
      this.countdown += dt;
      const beat = Math.min(3, Math.floor(this.countdown));
      if (beat !== this.lastBeat) {
        this.lastBeat = beat;
        this.events.push({ type: 'beep', at: this.time, final: beat === 3 });
      }
      if (this.countdown >= 3) {
        this.screen = SCREEN_RACE;
        this.banner('GO!', 1.2);
      }
      return;
    }
    if (this.screen !== SCREEN_RACE) return;
    this.time += dt;
    const circuit = this.circuit;
    for (const car of this.cars) {
      let input;
      if (car.isPlayer) input = drive;
      else input = driveAI(car, circuit, dt, car.skill, car.pace, this.rng);
      if (car.finished) input = driveAI(car, circuit, dt, 0.9, 0.9, this.rng);
      const prevSkid = car.skid;
      car.step(dt, input, circuit);
      if (car.scraping && !car.wasScraping) this.events.push({ type: 'scrape', at: this.time });
      car.wasScraping = car.scraping;
      if (car.skid > 0.55 && Math.abs(car.speed) > 80 && this.time - this.lastSkidAt > 0.12) {
        this.lastSkidAt = this.time;
        this.events.push({ type: 'skid', at: this.time, car });
      }
      // Lap counting: the start line is s = 0; crossing it wraps s.
      const s = car.loc.s;
      const prev = car.prevS;
      if (prev > circuit.length * 0.8 && s < circuit.length * 0.2) {
        car.lap += 1;
        const lapTime = this.time - car.lapStart;
        car.lapStart = this.time;
        if (car.lap === 1) {
          // First crossing is the start, not a lap.
        } else {
          car.lastLap = lapTime;
          if (!car.bestLap || lapTime < car.bestLap) car.bestLap = lapTime;
          this.events.push({ type: 'lap', at: this.time, car, lap: car.lap - 1 });
          if (car.isPlayer) {
            if (car.lap - 1 === RACE_LAPS) {
              car.finished = true;
              car.finishTime = this.time;
              this.events.push({ type: 'finish', at: this.time, car });
              this.banner(`FINISH — P${car.position}`, 3);
            } else if (car.lap - 1 === RACE_LAPS - 1) {
              this.banner('FINAL LAP', 2.2);
            } else {
              this.banner(`LAP ${car.lap - 1}/${RACE_LAPS}`, 1.6);
            }
          }
        }
      }
      car.prevS = s;
      car.raceTime = this.time;
    }
    this.updatePositions();
    if (this.cars.every((c) => c.finished) || (this.player.finished && this.time - this.player.finishTime > 25)) {
      this.screen = SCREEN_RESULTS;
      this.events.push({ type: 'results', at: this.time });
    }
  }

  updatePositions() {
    const order = [...this.cars].sort((a, b) => {
      if (a.finished !== b.finished) return a.finished ? -1 : 1;
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      return b.progress - a.progress;
    });
    order.forEach((car, i) => { car.position = i + 1; });
    this.standings = order;
  }

  /** Results rows: name, car, laps, best lap, total time, gap to winner. */
  results() {
    const rows = [...this.cars].sort((a, b) => {
      if (a.finished !== b.finished) return a.finished ? -1 : 1;
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      return b.progress - a.progress;
    });
    const winner = rows[0];
    return rows.map((car, i) => ({
      pos: i + 1,
      name: car.name,
      color: car.color,
      carName: car.spec.name,
      laps: Math.min(RACE_LAPS, Math.max(0, car.lap - 1)),
      best: car.bestLap,
      total: car.finished ? car.finishTime : null,
      gap: car.finished && winner.finished ? car.finishTime - winner.finishTime : null,
      isPlayer: car.isPlayer,
    }));
  }
}

export function formatTime(t) {
  if (t === null || t === undefined || !Number.isFinite(t)) return '--:--.---';
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return `${String(m).padStart(2, '0')}:${s.toFixed(3).padStart(6, '0')}`;
}

export function formatGap(g) {
  if (g === null || g === undefined) return '';
  if (g === 0) return 'Winner';
  return `+${g.toFixed(3)}`;
}
