// levels.js — the four charts of the Sunken Orchard, smallest to deepest.
"use strict";
window.Reef = window.Reef || {};

Reef.CHARTS = [
  {
    id: "orchard", numeral: "I", name: "The Sunken Orchard",
    cols: 15, rows: 10, seed: "orchard-11", parSeconds: 90,
    jellies: 2, currents: 4, braid: 0.10,
    blurb: "15 × 10 · gentle currents",
  },
  {
    id: "kelp", numeral: "II", name: "Kelp Cathedral",
    cols: 19, rows: 12, seed: "kelp-23", parSeconds: 130,
    jellies: 3, currents: 7, braid: 0.08,
    blurb: "19 × 12 · taller walls",
  },
  {
    id: "wreck", numeral: "III", name: "The Cartographer's Wreck",
    cols: 23, rows: 14, seed: "wreck-37", parSeconds: 175,
    jellies: 4, currents: 10, braid: 0.07,
    blurb: "23 × 14 · jellyfish drift",
  },
  {
    id: "abyss", numeral: "IV", name: "Abyssal Nursery",
    cols: 27, rows: 16, seed: "abyss-53", parSeconds: 230,
    jellies: 6, currents: 14, braid: 0.06,
    blurb: "27 × 16 · the deep chart",
  },
];
