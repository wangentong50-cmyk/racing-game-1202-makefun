// Sunset GP — a race car: arcade physics (accelerate, brake, steer, drift,
// grass drag, wall scrape) and the AI driver that races the same physics.
import { TRACK } from './config.js';

const TAU = Math.PI * 2;

function wrapAngle(a) {
  while (a > Math.PI) a -= TAU;
  while (a < -Math.PI) a += TAU;
  return a;
}

export class Car {
  constructor(spec, color, name, isPlayer) {
    this.spec = spec;
    this.color = color;
    this.name = name;
    this.isPlayer = isPlayer;
    this.reset(0, 0, 0);
    this.lap = 0;
    this.raceTime = 0;
    this.lastLap = null;
    this.bestLap = null;
    this.lapStart = 0;
    this.finished = false;
    this.finishTime = null;
    this.position = 0;
    this.offTrack = false;
    this.drifting = false;
    this.scraping = false;
    this.speedKmh = 0;
    this.progress = 0; // total metres raced (laps * length + s)
    this.hint = 0;
    this.skid = 0; // 0..1 how hard the tyres are sliding
    this.wobble = 0; // AI steering noise seed
  }

  reset(x, y, angle) {
    this.x = x; this.y = y;
    this.angle = angle;
    this.speed = 0;
    this.steer = 0;
    this.throttle = 0;
    this.brake = 0;
    this.handbrake = false;
  }

  /** One physics step. `input` is { steer (-1..1), throttle (0..1), brake (0..1), handbrake }. */
  step(dt, input, circuit) {
    const spec = this.spec;
    // Steering: less bite at speed, more when drifting.
    const steerAuthority = 1.9 / (1 + Math.abs(this.speed) / 190);
    const targetSteer = (input.steer || 0) * steerAuthority;
    this.steer += (targetSteer - this.steer) * Math.min(1, dt * 9);
    const grip = spec.grip * (input.handbrake ? 0.45 : 1);
    this.angle += this.steer * (this.speed / 95) * grip * 0.55 * dt * 3.2;
    this.drifting = input.handbrake && Math.abs(this.speed) > 60;

    // Longitudinal: engine, brakes, drag, grass.
    const loc = circuit.locate(this.x, this.y, this.hint);
    this.hint = loc.index;
    const absLat = Math.abs(loc.lateral);
    this.offTrack = absLat > TRACK.halfWidth;
    const onGrass = absLat > TRACK.halfWidth + TRACK.kerb;
    let accel = 0;
    if (input.throttle) accel += spec.accel * input.throttle;
    if (input.brake) accel -= spec.brake * input.brake;
    if (input.throttle && this.speed < 0) accel += spec.brake; // reverse out of a brake
    const drag = 0.00042 * this.speed * Math.abs(this.speed) + (onGrass ? 2.4 : 0.35) * this.speed * 0.12;
    this.speed += (accel - drag) * dt;
    const top = onGrass ? spec.topSpeed * 0.42 : spec.topSpeed;
    if (this.speed > top) this.speed = top;
    if (this.speed < -70) this.speed = -70;

    // Walls: the kerb's outer edge stops the car with a scrape, not a teleport.
    const limit = TRACK.halfWidth + TRACK.kerb + TRACK.wallMargin;
    this.scraping = false;
    if (absLat > limit) {
      const p = circuit.points[loc.index];
      const nx = Math.cos(p.angle + Math.PI / 2);
      const ny = Math.sin(p.angle + Math.PI / 2);
      const sign = Math.sign(loc.lateral);
      this.x = p.x + nx * sign * limit;
      this.y = p.y + ny * sign * limit;
      // Kill the outward velocity component.
      const vx = Math.cos(this.angle) * this.speed;
      const vy = Math.sin(this.angle) * this.speed;
      const outward = vx * nx * sign + vy * ny * sign;
      if (outward > 0) {
        // Slide along the wall instead of grinding to a halt: keep most of
        // the speed, bleed a little, and point the nose back down the road.
        this.speed *= 0.94;
        this.angle += wrapAngle(p.angle - this.angle) * 0.12;
        this.scraping = true;
      }
    }

    const slide = this.drifting ? 0.35 : 0;
    const moveAngle = this.angle + (this.steer * slide * Math.sign(this.speed));
    this.x += Math.cos(moveAngle) * this.speed * dt;
    this.y += Math.sin(moveAngle) * this.speed * dt;

    // Skid amount drives smoke, marks and sound.
    const lateralSlide = Math.abs(this.steer) * Math.abs(this.speed) / 300;
    this.skid = Math.max(this.drifting ? 0.85 : 0, Math.min(1, lateralSlide + (this.scraping ? 0.7 : 0)));
    this.speedKmh = Math.abs(this.speed) * 0.9;
    this.loc = loc;
    // Progress is distance raced from the grid: s measured from the start
    // line, negative while still behind it, plus a lap each crossing.
    const sRel = loc.s > circuit.length / 2 ? loc.s - circuit.length : loc.s;
    this.progress = (this.lap - 1) * circuit.length + sRel;
  }
}

/**
 * The AI driver: chase a point up the road, brake for the corner after it,
 * and hold a racing line a little inside the apex. `skill` (0..1) sets how
 * cleanly it drives; `pace` (0.8..1.15) is the rubber band.
 */
export function driveAI(car, circuit, dt, skill, pace, rng) {
  const loc = car.loc;
  const look = 55 + Math.abs(car.speed) * 0.55;
  const target = circuit.pointAt(loc.s, look);
  // Racing line: cut toward the inside of the corner ahead.
  const ahead = circuit.pointAt(loc.s, look * 1.9);
  let turn = ahead.angle - loc.angle;
  while (turn > Math.PI) turn -= TAU;
  while (turn < -Math.PI) turn += TAU;
  let lineOffset = Math.max(-26, Math.min(26, -turn * 42));
  // Running wide: forget the racing line, aim back at the centreline.
  if (Math.abs(loc.lateral) > TRACK.halfWidth * 0.7) lineOffset = -loc.lateral * 0.85;
  const tx = target.x + Math.cos(target.angle + Math.PI / 2) * lineOffset;
  const ty = target.y + Math.sin(target.angle + Math.PI / 2) * lineOffset;

  const want = Math.atan2(ty - car.y, tx - car.x);
  let steer = wrapAngle(want - car.angle) * 1.5;
  steer = Math.max(-1, Math.min(1, steer));
  // A little human wobble so rivals never look glued to a rail.
  car.wobble += dt * 2.1;
  steer += Math.sin(car.wobble * 1.7 + car.name.length) * 0.05 * (1 - skill);

  // Brake when the corner ahead is sharper than this speed can take.
  const sharp = circuit.curvatureAhead(loc.s, 150);
  const cornerSpeed = 250 - sharp * 160;
  const throttle = car.speed < cornerSpeed * pace ? 1 : 0;
  const brake = car.speed > cornerSpeed * pace + 26 ? 1 : 0;
  return { steer, throttle, brake, handbrake: false };
}
