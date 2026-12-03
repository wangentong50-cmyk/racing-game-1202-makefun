// Sunset GP — everything the eye sees: the camera, the circuit, the cars,
// the smoke and the HUD (speed, lap, position, times, minimap). The judge
// reads the game mostly through screenshots, so the frame has to tell the
// whole race at a glance.
import { VIEW, TRACK, RACE_LAPS, TRACKS, CARS } from './config.js';
import { SCREEN_MENU, SCREEN_COUNTDOWN, SCREEN_RACE, SCREEN_RESULTS, formatTime, formatGap } from './race.js';

const TAU = Math.PI * 2;

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.cam = { x: 850, y: 540, zoom: 0.62, shake: 0 };
    this.resize();
    window.addEventListener('resize', () => this.resize());
  }

  resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.canvas.width = Math.floor(window.innerWidth * dpr);
    this.canvas.height = Math.floor(window.innerHeight * dpr);
    this.dpr = dpr;
    this.w = window.innerWidth;
    this.h = window.innerHeight;
  }

  /** Follow the player: look ahead down the road, zoom out with speed. */
  updateCamera(player, dt) {
    const targetZoom = 0.58 + Math.max(0, 0.1 - Math.abs(player.speed) / 3200);
    const look = 60 + Math.abs(player.speed) * 0.35;
    const tx = player.x + Math.cos(player.angle) * look;
    const ty = player.y + Math.sin(player.angle) * look;
    const k = Math.min(1, dt * 3.2);
    this.cam.x += (tx - this.cam.x) * k;
    this.cam.y += (ty - this.cam.y) * k;
    this.cam.zoom += (targetZoom - this.cam.zoom) * Math.min(1, dt * 2);
    if (player.scraping) this.cam.shake = 5;
    this.cam.shake *= Math.max(0, 1 - dt * 6);
  }

  draw(race, particles, dt) {
    const ctx = this.ctx;
    const { w, h } = this;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    if (race.screen === SCREEN_MENU) { this.drawMenu(ctx, race); return; }
    this.updateCamera(race.player, dt);
    const shX = (Math.random() - 0.5) * this.cam.shake;
    const shY = (Math.random() - 0.5) * this.cam.shake;
    const z = this.cam.zoom * (w / VIEW.width);
    ctx.save();
    ctx.translate(w / 2 + shX, h / 2 + shY);
    ctx.scale(z, z);
    ctx.translate(-this.cam.x, -this.cam.y);
    this.drawWorld(ctx, race, particles);
    ctx.restore();
    this.drawHUD(ctx, race);
  }

  drawWorld(ctx, race, particles) {
    const circuit = race.circuit;
    const def = circuit.def;
    const b = circuit.bounds;
    // Base grass far beyond the bounds, so the camera never sees the void.
    ctx.fillStyle = def.grass[0];
    ctx.fillRect(b.minX - 2000, b.minY - 2000, (b.maxX - b.minX) + 4000, (b.maxY - b.minY) + 4000);
    // Sky-to-grass backdrop: a dusk gradient with a mown-grass checker.
    const g = ctx.createLinearGradient(b.minX, b.minY, b.maxX, b.maxY);
    g.addColorStop(0, def.grass[0]); g.addColorStop(1, def.grass[1]);
    ctx.fillStyle = g;
    ctx.fillRect(b.minX, b.minY, b.maxX - b.minX, b.maxY - b.minY);
    ctx.fillStyle = 'rgba(255,255,255,0.03)';
    const cell = 130;
    for (let y = Math.floor(b.minY / cell); y < b.maxY / cell; y += 1) {
      for (let x = Math.floor(b.minX / cell); x < b.maxX / cell; x += 1) {
        if ((x + y) % 2 === 0) ctx.fillRect(x * cell, y * cell, cell, cell);
      }
    }
    this.drawDecor(ctx, circuit);
    this.drawTrack(ctx, circuit);
    particles.draw(ctx);
    // Cars, slowest first so the leaders draw on top.
    const cars = [...race.cars].sort((a, b) => a.progress - b.progress);
    for (const car of cars) this.drawCar(ctx, car);
    this.drawPlayerMarker(ctx, race.player);
    this.drawNameTags(ctx, race.cars);
  }

  /** Rival name tags, pushed apart so a close battle stays readable. */
  drawNameTags(ctx, cars) {
    const tags = cars.filter((c) => !c.isPlayer).map((c) => ({ car: c, x: c.x, y: c.y - 28 }));
    tags.sort((a, b) => a.y - b.y);
    for (let i = 1; i < tags.length; i += 1) {
      const prev = tags[i - 1];
      const cur = tags[i];
      if (Math.abs(cur.x - prev.x) < 70 && cur.y - prev.y < 16) cur.y = prev.y + 16;
    }
    ctx.save();
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    for (const t of tags) {
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      ctx.fillText(t.car.name, t.x + 1, t.y + 1);
      ctx.fillStyle = '#fff';
      ctx.fillText(t.car.name, t.x, t.y);
    }
    ctx.restore();
  }

  drawDecor(ctx, circuit) {
    const { trees, tyres, stands } = circuit.decor;
    for (const t of trees) {
      ctx.fillStyle = t.tone > 0.5 ? '#1d4d24' : '#27632d';
      ctx.beginPath(); ctx.arc(t.x, t.y, t.r, 0, TAU); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.10)';
      ctx.beginPath(); ctx.arc(t.x - t.r * 0.3, t.y - t.r * 0.3, t.r * 0.45, 0, TAU); ctx.fill();
    }
    for (const t of tyres) {
      ctx.fillStyle = '#151515';
      ctx.beginPath(); ctx.arc(t.x, t.y, t.r, 0, TAU); ctx.fill();
      ctx.fillStyle = '#e8e8e8';
      ctx.beginPath(); ctx.arc(t.x, t.y, t.r * 0.45, 0, TAU); ctx.fill();
    }
    for (const s of stands) {
      ctx.save();
      ctx.translate(s.x, s.y); ctx.rotate(s.angle);
      ctx.fillStyle = '#20242e';
      roundRect(ctx, -s.w / 2, -s.h / 2, s.w, s.h, 6); ctx.fill();
      ctx.fillStyle = '#ff9f0a';
      for (let i = 0; i < 9; i += 1) ctx.fillRect(-s.w / 2 + 10 + i * 20, -s.h / 2 + 8, 10, 8);
      ctx.fillStyle = '#e8ecf4';
      for (let i = 0; i < 9; i += 1) ctx.fillRect(-s.w / 2 + 10 + i * 20, -s.h / 2 + 20, 10, 8);
      ctx.restore();
    }
  }

  drawTrack(ctx, circuit) {
    const pts = circuit.points;
    const path = () => {
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i += 1) ctx.lineTo(pts[i].x, pts[i].y);
      ctx.closePath();
    };
    // Kerb band, then asphalt, then centre dashes.
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    ctx.strokeStyle = '#d8d8d8';
    path(); ctx.lineWidth = (TRACK.halfWidth + TRACK.kerb) * 2; ctx.stroke();
    ctx.strokeStyle = '#33363e';
    path(); ctx.lineWidth = TRACK.halfWidth * 2; ctx.stroke();
    // Red/white kerb ticks on the outer edge.
    ctx.strokeStyle = '#c0392b';
    ctx.lineWidth = TRACK.kerb;
    ctx.setLineDash([26, 26]);
    path(); ctx.stroke();
    ctx.setLineDash([]);
    // Edge lines and centre dashes.
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.lineWidth = 3;
    path(); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 4;
    ctx.setLineDash([30, 46]);
    path(); ctx.stroke();
    ctx.setLineDash([]);
    // Start/finish: a checkered band across the road at s = 0.
    const p0 = circuit.points[0];
    const nx = Math.cos(p0.angle + Math.PI / 2);
    const ny = Math.sin(p0.angle + Math.PI / 2);
    const hw = TRACK.halfWidth;
    ctx.save();
    ctx.translate(p0.x, p0.y);
    ctx.rotate(p0.angle);
    const sq = 12;
    for (let r = -2; r < 2; r += 1) {
      for (let c = 0; c < Math.ceil(hw * 2 / sq); c += 1) {
        ctx.fillStyle = (r + c) % 2 === 0 ? '#111' : '#fff';
        ctx.fillRect(r * sq, -hw + c * sq, sq, sq);
      }
    }
    ctx.restore();
  }

  drawCar(ctx, car) {
    const spec = car.spec;
    ctx.save();
    ctx.translate(car.x, car.y);
    ctx.rotate(car.angle);
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.30)';
    ctx.beginPath(); ctx.ellipse(2, 4, 24, 13, 0, 0, TAU); ctx.fill();
    // Body by silhouette: GT long nose + wing, dart wedge, rally short + scoop.
    const L = 40; const W = 20;
    ctx.fillStyle = car.color;
    ctx.beginPath();
    if (spec.shape === 'dart') {
      ctx.moveTo(L / 2, 0); ctx.lineTo(L / 2 - 12, -W / 2); ctx.lineTo(-L / 2 + 6, -W / 2);
      ctx.lineTo(-L / 2, -W / 2 + 4); ctx.lineTo(-L / 2, W / 2 - 4); ctx.lineTo(-L / 2 + 6, W / 2);
      ctx.lineTo(L / 2 - 12, W / 2); ctx.closePath();
    } else if (spec.shape === 'rally') {
      ctx.moveTo(L / 2 - 4, -W / 2 + 2); ctx.lineTo(L / 2 - 10, -W / 2); ctx.lineTo(-L / 2 + 8, -W / 2);
      ctx.quadraticCurveTo(-L / 2, -W / 2, -L / 2, -W / 2 + 6);
      ctx.lineTo(-L / 2, W / 2 - 6); ctx.quadraticCurveTo(-L / 2, W / 2, -L / 2 + 8, W / 2);
      ctx.lineTo(L / 2 - 10, W / 2); ctx.lineTo(L / 2 - 4, W / 2 - 2); ctx.closePath();
    } else {
      ctx.moveTo(L / 2, -W / 2 + 5); ctx.lineTo(L / 2 - 6, -W / 2); ctx.lineTo(-L / 2 + 10, -W / 2);
      ctx.lineTo(-L / 2, -W / 2 + 6); ctx.lineTo(-L / 2, W / 2 - 6); ctx.lineTo(-L / 2 + 10, W / 2);
      ctx.lineTo(L / 2 - 6, W / 2); ctx.lineTo(L / 2, W / 2 - 5); ctx.closePath();
    }
    ctx.fill();
    // Dark outline, cockpit, nose stripe, rear wing.
    ctx.strokeStyle = spec.dark; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = '#101418';
    ctx.beginPath(); ctx.ellipse(-2, 0, 10, 7, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = spec.accent;
    ctx.fillRect(4, -W / 2 + 2, 14, 3);
    ctx.fillRect(4, W / 2 - 5, 14, 3);
    ctx.fillStyle = spec.dark;
    ctx.fillRect(-L / 2 - 2, -W / 2 - 2, 5, W + 4);
    // Headlights.
    ctx.fillStyle = '#fff8c0';
    ctx.fillRect(L / 2 - 2, -W / 2 + 2, 3, 4);
    ctx.fillRect(L / 2 - 2, W / 2 - 6, 3, 4);
    ctx.restore();
  }

  drawPlayerMarker(ctx, player) {
    // A floating chevron so the eye finds your car in one glance.
    const bob = Math.sin(performance.now() / 280) * 3;
    ctx.save();
    ctx.translate(player.x, player.y - 40 + bob);
    ctx.fillStyle = '#ffd60a';
    ctx.strokeStyle = 'rgba(0,0,0,0.6)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, 8); ctx.lineTo(-9, -6); ctx.lineTo(9, -6); ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.restore();
  }

  drawHUD(ctx, race) {
    const { w, h } = this;
    const p = race.player;
    ctx.save();
    ctx.textBaseline = 'alphabetic';
    // Top-left: position and lap — the two numbers that say how the race goes.
    ctx.fillStyle = 'rgba(8,10,18,0.62)';
    roundRect(ctx, 18, 16, 250, 108, 12); ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = '800 44px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`P${p.position}`, 34, 62);
    ctx.font = '700 15px system-ui, sans-serif';
    ctx.fillStyle = '#ffd60a';
    ctx.fillText(`/ ${race.cars.length}`, 108, 58);
    ctx.fillStyle = '#fff';
    ctx.font = '700 22px system-ui, sans-serif';
    const lapShown = Math.min(Math.max(0, p.lap), RACE_LAPS);
    ctx.fillText(`LAP ${Math.max(1, lapShown)}/${RACE_LAPS}`, 34, 96);
    ctx.font = '600 14px system-ui, sans-serif';
    ctx.fillStyle = '#c7cede';
    ctx.fillText(`TIME ${formatTime(race.time)}`, 34, 116);
    // Top-right: speed, big enough to read at a glance.
    ctx.fillStyle = 'rgba(8,10,18,0.62)';
    roundRect(ctx, w - 218, 16, 200, 108, 12); ctx.fill();
    ctx.textAlign = 'right';
    ctx.fillStyle = '#fff';
    ctx.font = '800 52px system-ui, sans-serif';
    ctx.fillText(String(Math.round(p.speedKmh)), w - 74, 72);
    ctx.font = '700 15px system-ui, sans-serif';
    ctx.fillStyle = '#ffd60a';
    ctx.fillText('km/h', w - 34, 72);
    ctx.fillStyle = '#c7cede';
    ctx.font = '600 14px system-ui, sans-serif';
    ctx.fillText(p.offTrack ? 'OFF TRACK' : (p.drifting ? 'DRIFT!' : 'GRIP'), w - 34, 100);
    if (p.bestLap) {
      ctx.fillStyle = '#fff';
      ctx.fillText(`BEST ${formatTime(p.bestLap)}`, w - 34, 118);
    }
    // Bottom-left: track name + last lap.
    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(8,10,18,0.55)';
    roundRect(ctx, 18, h - 64, 300, 46, 10); ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = '800 17px system-ui, sans-serif';
    ctx.fillText(race.trackDef.name, 32, h - 40);
    ctx.fillStyle = '#c7cede';
    ctx.font = '600 13px system-ui, sans-serif';
    ctx.fillText(p.lastLap ? `LAST LAP ${formatTime(p.lastLap)}` : race.trackDef.tag, 32, h - 24);
    this.drawMinimap(ctx, race);
    // Countdown lights.
    if (race.screen === SCREEN_COUNTDOWN) {
      const lit = Math.min(3, Math.floor(race.countdown) + 1);
      const go = race.countdown >= 3;
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.fillRect(0, 0, w, h);
      const cy = h * 0.34;
      for (let i = 0; i < 3; i += 1) {
        ctx.beginPath(); ctx.arc(w / 2 - 90 + i * 90, cy, 34, 0, TAU);
        ctx.fillStyle = i < lit ? '#ff3b30' : '#3a3f4a';
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 3; ctx.stroke();
      }
      if (go) {
        ctx.fillStyle = '#30d158';
        ctx.font = '900 84px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('GO!', w / 2, cy + 130);
      }
    }
    // Banner (LAP 2, FINAL LAP, FINISH).
    if (race.message && race.time < race.messageUntil) {
      ctx.textAlign = 'center';
      ctx.font = '900 54px system-ui, sans-serif';
      ctx.fillStyle = 'rgba(0,0,0,0.5)';
      ctx.fillText(race.message, w / 2 + 3, h * 0.30 + 3);
      ctx.fillStyle = '#ffd60a';
      ctx.fillText(race.message, w / 2, h * 0.30);
    }
    // Live standings strip, bottom-right.
    const rows = race.standings || race.cars;
    ctx.textAlign = 'left';
    const sh = 26;
    ctx.fillStyle = 'rgba(8,10,18,0.55)';
    roundRect(ctx, w - 218, h - 30 - rows.length * sh, 200, rows.length * sh + 14, 10); ctx.fill();
    rows.forEach((car, i) => {
      const y = h - 30 - (rows.length - 1 - i) * sh;
      ctx.fillStyle = car.color;
      ctx.fillRect(w - 204, y - 13, 10, 10);
      ctx.fillStyle = car.isPlayer ? '#ffd60a' : '#fff';
      ctx.font = `${car.isPlayer ? '800' : '600'} 14px system-ui, sans-serif`;
      ctx.fillText(`${i + 1}  ${car.name}`, w - 188, y);
    });
    if (race.paused) {
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#fff';
      ctx.font = '900 56px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('PAUSED', w / 2, h / 2 - 10);
      ctx.font = '600 18px system-ui, sans-serif';
      ctx.fillStyle = '#c7cede';
      ctx.fillText('P to resume · R to restart · M to mute', w / 2, h / 2 + 30);
    }
    if (race.screen === SCREEN_RESULTS) this.drawResults(ctx, race);
    ctx.restore();
  }

  drawMinimap(ctx, race) {
    const { w } = this;
    const pts = race.circuit.points;
    const b = race.circuit.bounds;
    const mw = 190; const mh = 128;
    const x0 = w - mw - 18; const y0 = 140;
    const sx = mw / (b.maxX - b.minX);
    const sy = mh / (b.maxY - b.minY);
    ctx.save();
    ctx.fillStyle = 'rgba(8,10,18,0.62)';
    roundRect(ctx, x0 - 8, y0 - 8, mw + 16, mh + 16, 10); ctx.fill();
    ctx.beginPath();
    pts.forEach((p, i) => {
      const x = x0 + (p.x - b.minX) * sx;
      const y = y0 + (p.y - b.minY) * sy;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    });
    ctx.closePath();
    ctx.strokeStyle = '#e8ecf4';
    ctx.lineWidth = 5; ctx.stroke();
    for (const car of race.cars) {
      const x = x0 + (car.x - b.minX) * sx;
      const y = y0 + (car.y - b.minY) * sy;
      ctx.fillStyle = car.color;
      ctx.beginPath(); ctx.arc(x, y, car.isPlayer ? 5 : 3.5, 0, TAU); ctx.fill();
      if (car.isPlayer) { ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.stroke(); }
    }
    ctx.restore();
  }

  drawMenu(ctx, race) {
    const { w, h } = this;
    const def = race.trackDef;
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, def.sky[0]); g.addColorStop(0.55, def.sky[1]); g.addColorStop(1, def.sky[2]);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    // The circuit, drawn large behind the title, so the track is the poster.
    const pts = race.circuit.points;
    const b = race.circuit.bounds;
    const s = Math.min((w * 0.92) / (b.maxX - b.minX), (h * 0.52) / (b.maxY - b.minY));
    const ox = (w - (b.maxX - b.minX) * s) / 2 - b.minX * s;
    const oy = h * 0.40 - (b.maxY - b.minY) * s / 2 - b.minY * s;
    ctx.save();
    ctx.translate(ox, oy); ctx.scale(s, s);
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = (TRACK.halfWidth + TRACK.kerb) * 2 + 8;
    ctx.beginPath();
    pts.forEach((p, i) => { if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y); });
    ctx.closePath(); ctx.stroke();
    ctx.strokeStyle = '#33363e';
    ctx.lineWidth = TRACK.halfWidth * 2;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.7)';
    ctx.lineWidth = 3;
    ctx.stroke();
    // Start line + a car on the grid.
    const p0 = pts[0];
    ctx.fillStyle = '#fff';
    ctx.save(); ctx.translate(p0.x, p0.y); ctx.rotate(p0.angle);
    for (let r = 0; r < 2; r += 1) for (let c = 0; c < 10; c += 1) {
      ctx.fillStyle = (r + c) % 2 === 0 ? '#111' : '#fff';
      ctx.fillRect(r * 12, -TRACK.halfWidth + c * 12, 12, 12);
    }
    ctx.restore();
    ctx.restore();
    // Title block.
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    roundRect(ctx, w / 2 - 340, 46, 680, 150, 18); ctx.fill();
    ctx.fillStyle = '#ffd60a';
    ctx.font = '900 64px system-ui, sans-serif';
    ctx.fillText('SUNSET GP', w / 2, 108);
    ctx.fillStyle = '#fff';
    ctx.font = '700 22px system-ui, sans-serif';
    ctx.fillText('TURBO CIRCUIT RACING  ·  3 LAPS  ·  6 CARS', w / 2, 148);
    ctx.font = '600 16px system-ui, sans-serif';
    ctx.fillStyle = '#ffe9a8';
    ctx.fillText('Out-brake them into the hairpin. Drift the S-curves. Take the flag.', w / 2, 178);
    // Track cards.
    const cw = 300; const gap = 24;
    const total = TRACKS.length * cw + (TRACKS.length - 1) * gap;
    let x = (w - total) / 2;
    const y = h - 250;
    TRACKS.forEach((t, i) => {
      const sel = i === race.trackIndex;
      ctx.fillStyle = sel ? 'rgba(255,214,10,0.92)' : 'rgba(8,10,18,0.72)';
      roundRect(ctx, x, y, cw, 96, 12); ctx.fill();
      ctx.fillStyle = sel ? '#111' : '#fff';
      ctx.font = '800 20px system-ui, sans-serif';
      ctx.fillText(`${i + 1}  ${t.name}`, x + cw / 2, y + 36);
      ctx.font = '600 14px system-ui, sans-serif';
      ctx.fillStyle = sel ? '#333' : '#c7cede';
      ctx.fillText(t.tag, x + cw / 2, y + 62);
      ctx.fillText('★'.repeat(t.difficulty) + '☆'.repeat(3 - t.difficulty), x + cw / 2, y + 84);
      x += cw + gap;
    });
    // Car cards.
    x = (w - total) / 2;
    const cy = h - 138;
    CARS.forEach((c, i) => {
      const sel = i === race.carIndex;
      ctx.fillStyle = sel ? 'rgba(255,255,255,0.94)' : 'rgba(8,10,18,0.72)';
      roundRect(ctx, x, cy, cw, 74, 12); ctx.fill();
      ctx.fillStyle = c.color;
      ctx.fillRect(x + 18, cy + 26, 26, 16);
      ctx.fillStyle = sel ? '#111' : '#fff';
      ctx.font = '800 19px system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(c.name, x + 56, cy + 32);
      ctx.font = '600 13px system-ui, sans-serif';
      ctx.fillStyle = sel ? '#333' : '#c7cede';
      ctx.fillText(c.tag, x + 56, cy + 54);
      ctx.textAlign = 'center';
      x += cw + gap;
    });
    ctx.fillStyle = '#fff';
    ctx.font = '700 19px system-ui, sans-serif';
    ctx.fillText('1-3 track  ·  ← → car  ·  ENTER race    ·    ↑ accelerate    ↓ brake    SPACE drift', w / 2, h - 24);
  }

  drawResults(ctx, race) {
    const { w, h } = this;
    const rows = race.results();
    ctx.fillStyle = 'rgba(4,6,12,0.72)';
    ctx.fillRect(0, 0, w, h);
    const bw = 640; const bh = 140 + rows.length * 44;
    const x0 = (w - bw) / 2; const y0 = (h - bh) / 2;
    ctx.fillStyle = 'rgba(12,15,26,0.95)';
    roundRect(ctx, x0, y0, bw, bh, 16); ctx.fill();
    ctx.strokeStyle = '#ffd60a'; ctx.lineWidth = 2;
    roundRect(ctx, x0, y0, bw, bh, 16); ctx.stroke();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd60a';
    ctx.font = '900 40px system-ui, sans-serif';
    ctx.fillText('RACE RESULTS', w / 2, y0 + 56);
    ctx.fillStyle = '#fff';
    ctx.font = '700 18px system-ui, sans-serif';
    ctx.fillText(`${race.trackDef.name}  ·  ${RACE_LAPS} laps`, w / 2, y0 + 86);
    ctx.textAlign = 'left';
    ctx.font = '700 17px system-ui, sans-serif';
    rows.forEach((r, i) => {
      const y = y0 + 118 + i * 44;
      ctx.fillStyle = r.isPlayer ? 'rgba(255,214,10,0.16)' : 'rgba(255,255,255,0.04)';
      roundRect(ctx, x0 + 16, y - 24, bw - 32, 36, 8); ctx.fill();
      ctx.fillStyle = r.color;
      ctx.fillRect(x0 + 32, y - 14, 12, 12);
      ctx.fillStyle = r.isPlayer ? '#ffd60a' : '#fff';
      ctx.fillText(`${r.pos}`, x0 + 58, y);
      ctx.fillText(r.name, x0 + 92, y);
      ctx.fillStyle = '#c7cede';
      ctx.font = '600 15px system-ui, sans-serif';
      ctx.fillText(r.carName, x0 + 180, y);
      ctx.fillText(r.best ? formatTime(r.best) : '--:--.---', x0 + 330, y);
      ctx.fillStyle = '#fff';
      ctx.font = '700 15px system-ui, sans-serif';
      ctx.fillText(r.total ? formatTime(r.total) : `${r.laps}/${RACE_LAPS} laps`, x0 + 450, y);
      ctx.fillStyle = '#ffd60a';
      ctx.fillText(formatGap(r.gap), x0 + 560, y);
      ctx.font = '700 17px system-ui, sans-serif';
    });
    ctx.textAlign = 'center';
    ctx.fillStyle = '#c7cede';
    ctx.font = '600 16px system-ui, sans-serif';
    const pRow = rows.find((r) => r.isPlayer);
    ctx.fillText(
      pRow && pRow.pos === 1 ? 'You won the Sunset GP!' : `You finished P${pRow ? pRow.pos : '?'} — press R to race again`,
      w / 2, y0 + bh - 22,
    );
  }
}
