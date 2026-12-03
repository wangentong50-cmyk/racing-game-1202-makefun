// Sunset GP — keyboard and touch input, read as one state object.
// Arrows/WASD drive, Space handbrakes, P pauses, R restarts, M mutes.
export class Input {
  constructor() {
    this.keys = new Set();
    this.touch = { steer: 0, throttle: 0, brake: 0, handbrake: false };
    this.pressed = new Set(); // edge-triggered keys, consumed by the game
    window.addEventListener('keydown', (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) e.preventDefault();
      if (!e.repeat) this.pressed.add(e.key.toLowerCase());
      this.keys.add(e.key.toLowerCase());
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.key.toLowerCase()));
    window.addEventListener('blur', () => this.keys.clear());
  }

  wasPressed(key) {
    if (this.pressed.has(key)) { this.pressed.delete(key); return true; }
    return false;
  }

  endFrame() { this.pressed.clear(); }

  down(...keys) { return keys.some((k) => this.keys.has(k)); }

  /** { steer (-1..1), throttle (0..1), brake (0..1), handbrake } for the player. */
  drive() {
    const left = this.down('arrowleft', 'a') ? 1 : 0;
    const right = this.down('arrowright', 'd') ? 1 : 0;
    return {
      steer: right - left + this.touch.steer,
      throttle: (this.down('arrowup', 'w') ? 1 : 0) + this.touch.throttle,
      brake: (this.down('arrowdown', 's') ? 1 : 0) + this.touch.brake,
      handbrake: this.down(' ') || this.touch.handbrake,
    };
  }
}
