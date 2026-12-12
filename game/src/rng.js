// rng.js — seeded randomness so every chart is reproducible from its seed.
"use strict";
window.Reef = window.Reef || {};

// mulberry32: tiny fast PRNG, good enough for reef generation.
Reef.makeRng = function makeRng(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

// Stable hash of a string seed ("orchard-7") into a 32-bit integer.
Reef.hashSeed = function hashSeed(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
};

Reef.rngInt = function rngInt(rng, n) { return Math.floor(rng() * n); };

Reef.shuffle = function shuffle(rng, list) {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Reef.rngInt(rng, i + 1);
    const tmp = list[i]; list[i] = list[j]; list[j] = tmp;
  }
  return list;
};
