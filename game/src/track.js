// Sunset GP — the circuit: a closed Catmull-Rom spline through the control
// points, sampled into a centreline, plus every query a car needs to race on
// it (where am I on the track, how far off the line, how sharp is the next
// corner) and the scenery that dresses it.
import { TRACK } from './config.js';
import { mulberry32 } from './rng.js';

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

export class Circuit {
  constructor(def, seed = 7) {
    this.def = def;
    this.points = this.buildSamples(def.points);
    this.length = this.points[this.points.length - 1].s;
    this.decor = this.buildDecor(seed);
    this.bounds = this.buildBounds();
  }

  buildSamples(control) {
    const raw = [];
    const n = control.length;
    for (let i = 0; i < n; i += 1) {
      const p0 = control[(i - 1 + n) % n];
      const p1 = control[i];
      const p2 = control[(i + 1) % n];
      const p3 = control[(i + 2) % n];
      const segs = 24;
      for (let j = 0; j < segs; j += 1) raw.push(catmullRom(p0, p1, p2, p3, j / segs));
    }
    // Resample to even spacing so "distance along track" is honest.
    const samples = [];
    let s = 0;
    let carry = 0;
    let prev = raw[0];
    samples.push({ x: prev[0], y: prev[1], s: 0, angle: 0 });
    for (let i = 1; i <= raw.length; i += 1) {
      const p = raw[i % raw.length];
      const dx = p[0] - prev[0];
      const dy = p[1] - prev[1];
      const d = Math.hypot(dx, dy);
      carry += d;
      while (carry >= TRACK.sampleStep) {
        carry -= TRACK.sampleStep;
        const f = 1 - carry / d;
        const x = prev[0] + dx * f;
        const y = prev[1] + dy * f;
        s += TRACK.sampleStep;
        samples.push({ x, y, s, angle: 0 });
      }
      prev = p;
    }
    for (let i = 0; i < samples.length; i += 1) {
      const a = samples[i];
      const b = samples[(i + 1) % samples.length];
      a.angle = Math.atan2(b.y - a.y, b.x - a.x);
    }
    return samples;
  }

  buildBounds() {
    let minX = Infinity; let minY = Infinity; let maxX = -Infinity; let maxY = -Infinity;
    for (const p of this.points) {
      minX = Math.min(minX, p.x); minY = Math.min(minY, p.y);
      maxX = Math.max(maxX, p.x); maxY = Math.max(maxY, p.y);
    }
    return { minX: minX - 220, minY: minY - 220, maxX: maxX + 220, maxY: maxY + 220 };
  }

  // Trees, tyre stacks and grandstands, seeded so the track never moves.
  buildDecor(seed) {
    const rng = mulberry32(seed);
    const trees = [];
    const tyres = [];
    const stands = [];
    const n = this.points.length;
    for (let i = 0; i < n; i += 8) {
      const p = this.points[i];
      const nx = Math.cos(p.angle + Math.PI / 2);
      const ny = Math.sin(p.angle + Math.PI / 2);
      const side = rng() > 0.5 ? 1 : -1;
      const off = TRACK.halfWidth + 60 + rng() * 170;
      const x = p.x + nx * side * off;
      const y = p.y + ny * side * off;
      if (rng() < 0.62) trees.push({ x, y, r: 12 + rng() * 14, tone: rng() });
      else if (rng() < 0.6) tyres.push({ x, y, r: 10 + rng() * 8 });
    }
    // Grandstands sit on the outside of two long straights, facing the track.
    for (const at of [0.08, 0.55]) {
      const idx = Math.floor(at * n);
      const p = this.points[idx];
      const nx = Math.cos(p.angle + Math.PI / 2);
      const ny = Math.sin(p.angle + Math.PI / 2);
      stands.push({ x: p.x + nx * 150, y: p.y + ny * 150, angle: p.angle, w: 190, h: 34 });
    }
    return { trees, tyres, stands };
  }

  /** Index of the centreline sample nearest (x, y), searching near a hint. */
  nearestIndex(x, y, hint = 0) {
    const n = this.points.length;
    let best = hint % n;
    let bestD = Infinity;
    // Coarse sweep every 4th sample, then refine around the winner.
    for (let i = 0; i < n; i += 4) {
      const p = this.points[i];
      const d = (p.x - x) * (p.x - x) + (p.y - y) * (p.y - y);
      if (d < bestD) { bestD = d; best = i; }
    }
    for (let k = -4; k <= 4; k += 1) {
      const i = (best + k + n) % n;
      const p = this.points[i];
      const d = (p.x - x) * (p.x - x) + (p.y - y) * (p.y - y);
      if (d < bestD) { bestD = d; best = i; }
    }
    return best;
  }

  /** { s, lateral, index, angle } — progress along the track and sideways offset. */
  locate(x, y, hint = 0) {
    const idx = this.nearestIndex(x, y, hint);
    const p = this.points[idx];
    const nx = Math.cos(p.angle + Math.PI / 2);
    const ny = Math.sin(p.angle + Math.PI / 2);
    const lateral = (x - p.x) * nx + (y - p.y) * ny;
    return { s: p.s, lateral, index: idx, angle: p.angle };
  }

  /** Centreline point `ahead` metres past distance s, plus its angle. */
  pointAt(s, ahead = 0) {
    const target = ((s + ahead) % this.length + this.length) % this.length;
    const idx = Math.min(this.points.length - 1, Math.floor(target / TRACK.sampleStep));
    const p = this.points[idx];
    return { x: p.x, y: p.y, angle: p.angle };
  }

  /** How sharp the road ahead is: 0 on a straight, up to ~1 in a hairpin. */
  curvatureAhead(s, look = 130) {
    const a0 = this.pointAt(s, 0).angle;
    const a1 = this.pointAt(s, look).angle;
    let d = a1 - a0;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    return Math.abs(d) / (Math.PI * 0.65);
  }

  /** Signed progress difference from a to b along the loop (-length/2 … length/2). */
  progressDelta(from, to) {
    let d = to - from;
    while (d > this.length / 2) d -= this.length;
    while (d < -this.length / 2) d += this.length;
    return d;
  }
}
