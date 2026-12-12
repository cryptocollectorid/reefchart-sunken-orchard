// audio.js — generated WebAudio: soft sonar blips, pearl chimes, a low
// watery pad. No audio files, nothing loaded.
"use strict";
window.Reef = window.Reef || {};

Reef.Sound = {
  ctx: null,
  muted: false,

  ensure() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.5;
      this.master.connect(this.ctx.destination);
    }
    if (this.ctx.state === "suspended") this.ctx.resume();
    return this.ctx;
  },

  tone(freq, seconds, type, gain, slideTo) {
    if (this.muted) return;
    const ctx = this.ensure();
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    const now = ctx.currentTime;
    osc.type = type || "sine";
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, now + seconds);
    env.gain.setValueAtTime(0, now);
    env.gain.linearRampToValueAtTime(gain || 0.12, now + 0.02);
    env.gain.exponentialRampToValueAtTime(0.0001, now + seconds);
    osc.connect(env); env.connect(this.master);
    osc.start(now); osc.stop(now + seconds + 0.05);
  },

  blip() { this.tone(880, 0.12, "sine", 0.05, 660); },          // charting a new cell
  pearl() { this.tone(1320, 0.35, "sine", 0.14); this.tone(1980, 0.45, "sine", 0.08); },
  gateOpen() { [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => this.tone(f, 0.4, "triangle", 0.12), i * 110)); },
  sting() { this.tone(220, 0.3, "sawtooth", 0.08, 110); },
  bump() { this.tone(140, 0.08, "triangle", 0.05); },
  win() { [659, 784, 988, 1319, 1568].forEach((f, i) => setTimeout(() => this.tone(f, 0.55, "triangle", 0.13), i * 130)); },
  lose() { [392, 330, 262].forEach((f, i) => setTimeout(() => this.tone(f, 0.5, "triangle", 0.11), i * 170)); },

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
    return this.muted;
  },
};
