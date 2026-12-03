// Sunset GP — every sound is synthesised with WebAudio: engine hum, skid,
// countdown beeps, lap chime and finish fanfare. No audio files, no network.
export class SoundBank {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.engine = null;
    this.skidGain = null;
  }

  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      this.ctx = new Ctx();
      // Engine: two detuned saws through a low-pass, pitch follows speed.
      const osc1 = this.ctx.createOscillator();
      const osc2 = this.ctx.createOscillator();
      osc1.type = 'sawtooth'; osc2.type = 'sawtooth';
      osc2.detune.value = 9;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass'; filter.frequency.value = 900;
      const gain = this.ctx.createGain();
      gain.gain.value = 0;
      osc1.connect(filter); osc2.connect(filter);
      filter.connect(gain); gain.connect(this.ctx.destination);
      osc1.start(); osc2.start();
      this.engine = { osc1, osc2, filter, gain };
      // Skid: looped noise, gain follows the slide.
      const len = this.ctx.sampleRate * 0.5;
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1;
      const noise = this.ctx.createBufferSource();
      noise.buffer = buf; noise.loop = true;
      const band = this.ctx.createBiquadFilter();
      band.type = 'bandpass'; band.frequency.value = 1100; band.Q.value = 0.8;
      const sg = this.ctx.createGain();
      sg.gain.value = 0;
      noise.connect(band); band.connect(sg); sg.connect(this.ctx.destination);
      noise.start();
      this.skidGain = sg;
    } catch {
      this.ctx = null;
    }
  }

  /** Call every frame with the player's speed (0..1) and skid (0..1). */
  engineHum(speed01, skid, racing) {
    if (!this.ctx || !this.engine) return;
    const t = this.ctx.currentTime;
    const rpm = 55 + speed01 * 165;
    this.engine.osc1.frequency.setTargetAtTime(rpm, t, 0.06);
    this.engine.osc2.frequency.setTargetAtTime(rpm * 1.5, t, 0.06);
    this.engine.filter.frequency.setTargetAtTime(500 + speed01 * 2200, t, 0.08);
    this.engine.gain.gain.setTargetAtTime(this.muted ? 0 : (racing ? 0.045 + speed01 * 0.05 : 0), t, 0.1);
    if (this.skidGain) this.skidGain.gain.setTargetAtTime(this.muted ? 0 : skid * 0.09, t, 0.05);
  }

  beep(freq, dur, type = 'sine', vol = 0.16) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type; osc.frequency.value = freq;
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(gain); gain.connect(this.ctx.destination);
    osc.start(t); osc.stop(t + dur + 0.02);
  }

  countdown(final) {
    this.beep(final ? 880 : 440, final ? 0.5 : 0.22, final ? 'triangle' : 'sine', 0.2);
  }

  lapChime() {
    this.beep(660, 0.14, 'triangle', 0.14);
    setTimeout(() => this.beep(990, 0.2, 'triangle', 0.14), 120);
  }

  fanfare() {
    [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => this.beep(f, 0.32, 'triangle', 0.18), i * 130));
  }

  thud() {
    this.beep(90, 0.16, 'sine', 0.25);
  }
}
