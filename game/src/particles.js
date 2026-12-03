// Sunset GP — the marks a race leaves behind: tyre smoke, wall sparks and
// the black skid lines that show where everyone braked and drifted.
export class Particles {
  constructor() {
    this.smoke = []; // {x, y, r, life, max}
    this.sparks = []; // {x, y, vx, vy, life}
    this.skids = []; // {x1, y1, x2, y2, a} — capped, oldest fades first
  }

  puff(x, y, n = 1) {
    for (let i = 0; i < n; i += 1) {
      this.smoke.push({ x: x + (Math.random() - 0.5) * 14, y: y + (Math.random() - 0.5) * 14, r: 5 + Math.random() * 7, life: 0, max: 0.55 + Math.random() * 0.4 });
    }
    if (this.smoke.length > 260) this.smoke.splice(0, this.smoke.length - 260);
  }

  spark(x, y, n = 6) {
    for (let i = 0; i < n; i += 1) {
      const a = Math.random() * Math.PI * 2;
      const sp = 90 + Math.random() * 180;
      this.sparks.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0, max: 0.25 + Math.random() * 0.2 });
    }
    if (this.sparks.length > 200) this.sparks.splice(0, this.sparks.length - 200);
  }

  skidLine(x1, y1, x2, y2) {
    this.skids.push({ x1, y1, x2, y2, a: 0.5 });
    if (this.skids.length > 900) this.skids.splice(0, this.skids.length - 900);
  }

  step(dt) {
    for (const p of this.smoke) { p.life += dt; p.r += dt * 26; }
    this.smoke = this.smoke.filter((p) => p.life < p.max);
    for (const s of this.sparks) { s.life += dt; s.x += s.vx * dt; s.y += s.vy * dt; s.vx *= 0.92; s.vy *= 0.92; }
    this.sparks = this.sparks.filter((s) => s.life < s.max);
    for (const k of this.skids) k.a -= dt * 0.02;
    this.skids = this.skids.filter((k) => k.a > 0.05);
  }

  draw(ctx) {
    // Skid marks under the cars.
    ctx.lineCap = 'round';
    for (const k of this.skids) {
      ctx.strokeStyle = `rgba(12,12,16,${k.a.toFixed(3)})`;
      ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(k.x1, k.y1); ctx.lineTo(k.x2, k.y2); ctx.stroke();
    }
    // Smoke puffs.
    for (const p of this.smoke) {
      const f = 1 - p.life / p.max;
      ctx.fillStyle = `rgba(230,230,235,${(0.34 * f).toFixed(3)})`;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
    }
    // Sparks.
    for (const s of this.sparks) {
      const f = 1 - s.life / s.max;
      ctx.fillStyle = `rgba(255,214,80,${f.toFixed(3)})`;
      ctx.fillRect(s.x - 2, s.y - 2, 4, 4);
    }
  }
}
