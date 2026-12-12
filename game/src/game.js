// game.js — REEFCHART: state, swimming, input, scoring, overlays, and a
// deterministic ?shot= mode that stages rich mid-game scenes (the same
// code path as play) for screenshots.
"use strict";
window.Reef = window.Reef || {};

const reefCanvas = document.getElementById("reef");
const chartCanvas = document.getElementById("minimap");
const reefCtx = reefCanvas.getContext("2d");
const chartCtx = chartCanvas.getContext("2d");
const overlay = document.getElementById("overlay");
const overlayCard = document.getElementById("overlay-card");
const toastEl = document.getElementById("toast");

const state = {
  chartIndex: 0,
  chart: Reef.CHARTS[0],
  maze: null,
  view: null,
  player: { x: 0.5, y: 0.5, facing: -Math.PI / 2, moving: false },
  jellies: [],
  explored: null,
  route: [],
  pearlsHeld: 0,
  hearts: 3,
  steps: 0,
  elapsed: 0,
  mode: "title", // title | playing | paused | help | won | lost
  invulnerableUntil: -1,
  frozen: false,
  fixedTime: 0,
  lastCell: "",
  toastUntil: 0,
  gateToastAt: -9,
  blipAt: 0,
};
const heldKeys = new Set();

function formatTime(seconds) {
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s < 10 ? "0" : ""}${s.toFixed(1)}`;
}
function chartedPercent() {
  let count = 0;
  for (let i = 0; i < state.explored.length; i++) if (state.explored[i]) count++;
  return Math.round((count / state.explored.length) * 100);
}
function liveScore() {
  return state.pearlsHeld * 300 + chartedPercent() * 6 + state.hearts * 100;
}

// ------------------------------------------------------------------- setup
function newChart(index) {
  state.chartIndex = index;
  state.chart = Reef.CHARTS[index];
  state.maze = Reef.generateMaze(state.chart);
  state.view = Reef.computeView(reefCanvas, state.maze);
  state.player = {
    x: state.maze.start.x + 0.5, y: state.maze.start.y + 0.5,
    facing: -Math.PI / 2, moving: false,
  };
  state.jellies = state.maze.jellySpawns.map((s, i) => ({
    x: s.x + 0.5, y: s.y + 0.5, tx: s.x + 0.5, ty: s.y + 0.5,
    cellX: s.x, cellY: s.y, phase: i * 1.7,
  }));
  state.explored = new Uint8Array(state.maze.cols * state.maze.rows);
  state.route = [];
  state.pearlsHeld = 0;
  state.hearts = 3;
  state.steps = 0;
  state.elapsed = 0;
  state.invulnerableUntil = -1;
  state.lastCell = `${state.maze.start.x},${state.maze.start.y}`;
  revealAround(state.player.x, state.player.y, 2.3);
  document.getElementById("chart-name").textContent =
    `Chart ${state.chart.numeral} · ${state.chart.name}`;
  document.getElementById("stat-par").textContent = `par ${formatTime(state.chart.parSeconds)}`;
  updateHud();
}

function revealAround(cx, cy, radius) {
  const { maze } = state;
  let fresh = 0;
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      if (Math.hypot(x + 0.5 - cx, y + 0.5 - cy) <= radius) {
        const i = y * maze.cols + x;
        if (!state.explored[i]) { state.explored[i] = 1; fresh++; }
      }
    }
  }
  return fresh;
}

function toast(text, seconds) {
  toastEl.textContent = text;
  toastEl.classList.remove("hidden");
  state.toastUntil = performance.now() / 1000 + (seconds || 2.4);
}

function updateHud() {
  document.getElementById("stat-time").textContent = formatTime(state.elapsed);
  document.getElementById("stat-steps").textContent = String(state.steps);
  document.getElementById("stat-pearls").textContent =
    "● ".repeat(state.pearlsHeld) + "○ ".repeat(3 - state.pearlsHeld);
  const pct = chartedPercent();
  document.getElementById("stat-charted").textContent = `${pct}%`;
  document.getElementById("chart-pct").textContent = `${pct}% charted`;
  document.getElementById("stat-score").textContent = String(liveScore());
  document.getElementById("stat-hearts").textContent =
    "♥".repeat(state.hearts) + "♡".repeat(Math.max(0, 3 - state.hearts));
  document.getElementById("objective").innerHTML = state.pearlsHeld >= 3
    ? "✦ The gate is <b>open</b> — swim out through the <b>Surface Gate</b> ↑"
    : `🦪 Gather <b>3 tide-pearls</b> (${state.pearlsHeld}/3), then swim out through the <b>Surface Gate</b> ↑`;
}

// ---------------------------------------------------------------- movement
// Wall segments (grid lines) around a point, for circle collision.
function nearbyWalls(cx, cy) {
  const { maze } = state;
  const segments = [];
  const x0 = Math.max(0, Math.floor(cx) - 1), x1 = Math.min(maze.cols - 1, Math.floor(cx) + 1);
  const y0 = Math.max(0, Math.floor(cy) - 1), y1 = Math.min(maze.rows - 1, Math.floor(cy) + 1);
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const w = maze.walls[y * maze.cols + x];
      if (w & 1) segments.push([x, y, x + 1, y]);
      if (w & 8) segments.push([x, y, x, y + 1]);
      if (w & 4) segments.push([x, y + 1, x + 1, y + 1]);
      if (w & 2) segments.push([x + 1, y, x + 1, y + 1]);
    }
  }
  return segments;
}

function swimBy(dx, dy) {
  const p = state.player;
  const radius = 0.3;
  p.x += dx; p.y += dy;
  for (const s of nearbyWalls(p.x, p.y)) {
    const vx = s[2] - s[0], vy = s[3] - s[1];
    const len2 = vx * vx + vy * vy;
    let u = len2 ? ((p.x - s[0]) * vx + (p.y - s[1]) * vy) / len2 : 0;
    u = Math.max(0, Math.min(1, u));
    const nearX = s[0] + vx * u, nearY = s[1] + vy * u;
    const distX = p.x - nearX, distY = p.y - nearY;
    const dist = Math.hypot(distX, distY);
    if (dist > 0 && dist < radius) {
      p.x = nearX + (distX / dist) * radius;
      p.y = nearY + (distY / dist) * radius;
    }
  }
  p.x = Math.max(radius, Math.min(state.maze.cols - radius, p.x));
  p.y = Math.max(radius, Math.min(state.maze.rows - radius, p.y));
}

function playerCell() {
  return {
    x: Math.max(0, Math.min(state.maze.cols - 1, Math.floor(state.player.x))),
    y: Math.max(0, Math.min(state.maze.rows - 1, Math.floor(state.player.y))),
  };
}

function update(dt) {
  if (state.mode !== "playing") return;
  state.elapsed += dt;
  const p = state.player;

  // Steering: held keys win; otherwise follow the charted click-route.
  let vx = 0, vy = 0;
  if (heldKeys.has("left")) vx -= 1;
  if (heldKeys.has("right")) vx += 1;
  if (heldKeys.has("up")) vy -= 1;
  if (heldKeys.has("down")) vy += 1;
  const darting = heldKeys.has("dart");
  if (vx || vy) {
    state.route = [];
    const len = Math.hypot(vx, vy);
    vx /= len; vy /= len;
  } else if (state.route.length) {
    const target = state.route[0];
    const dx = target.x + 0.5 - p.x, dy = target.y + 0.5 - p.y;
    if (Math.hypot(dx, dy) < 0.09) state.route.shift();
    else { const len = Math.hypot(dx, dy); vx = dx / len; vy = dy / len; }
  }
  // Currents push whoever drifts over them.
  const cell = playerCell();
  const current = state.maze.currents.get(cell.y * state.maze.cols + cell.x);
  if (current) { vx += current.dx * 0.55; vy += current.dy * 0.55; }

  const speed = darting ? 5.6 : 3.35;
  p.moving = Boolean(vx || vy);
  if (p.moving) {
    p.facing = Math.atan2(vy, vx);
    swimBy(vx * speed * dt, vy * speed * dt);
  }

  // Steps are counted in cells swum; darting counts double.
  const nowCell = playerCell();
  const cellKey = `${nowCell.x},${nowCell.y}`;
  if (cellKey !== state.lastCell) {
    state.steps += darting ? 2 : 1;
    state.lastCell = cellKey;
  }
  const fresh = revealAround(p.x, p.y, 2.3);
  if (fresh > 0 && state.elapsed - state.blipAt > 0.9) {
    state.blipAt = state.elapsed;
    Reef.Sound.blip();
  }

  updateJellies(dt);
  checkPickups();
  updateHud();
}

function updateJellies(dt) {
  const { maze } = state;
  for (const jelly of state.jellies) {
    const dx = jelly.tx - jelly.x, dy = jelly.ty - jelly.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 0.05) {
      const open = Reef.DIRS.filter((d) =>
        !(maze.walls[jelly.cellY * maze.cols + jelly.cellX] & d.wall) &&
        Reef.inBounds(maze, jelly.cellX + d.dx, jelly.cellY + d.dy));
      if (open.length) {
        const d = open[Math.floor(Math.random() * open.length)];
        jelly.cellX += d.dx; jelly.cellY += d.dy;
        jelly.tx = jelly.cellX + 0.5; jelly.ty = jelly.cellY + 0.5;
      }
    } else {
      jelly.x += (dx / dist) * 0.85 * dt;
      jelly.y += (dy / dist) * 0.85 * dt;
    }
    // Sting.
    const p = state.player;
    if (Math.hypot(jelly.x - p.x, jelly.y - p.y) < 0.52 && state.elapsed > state.invulnerableUntil) {
      state.hearts -= 1;
      state.invulnerableUntil = state.elapsed + 2.2;
      Reef.Sound.sting();
      const away = Math.atan2(p.y - jelly.y, p.x - jelly.x);
      swimBy(Math.cos(away) * 0.55, Math.sin(away) * 0.55);
      if (state.hearts <= 0) { loseChart(); return; }
      toast(`🪼 Stung! ${state.hearts} ♥ left — mind the jellyfish`, 2.6);
    }
  }
}

function checkPickups() {
  const p = state.player;
  for (const pearl of state.maze.pearls) {
    if (pearl.taken) continue;
    if (Math.hypot(pearl.x + 0.5 - p.x, pearl.y + 0.5 - p.y) < 0.55) {
      pearl.taken = true;
      state.pearlsHeld += 1;
      Reef.Sound.pearl();
      if (state.pearlsHeld >= 3) {
        Reef.Sound.gateOpen();
        toast("✦ All 3 tide-pearls! The Surface Gate is OPEN ↑", 3.4);
      } else {
        toast(`🦪 Tide-pearl ${state.pearlsHeld} of 3 — the gate still sleeps`, 2.6);
      }
    }
  }
  const gate = state.maze.gate;
  if (Math.hypot(gate.x + 0.5 - p.x, gate.y + 0.5 - p.y) < 0.52) {
    if (state.pearlsHeld >= 3) winChart();
    else if (state.elapsed - state.gateToastAt > 3) {
      state.gateToastAt = state.elapsed;
      toast(`🔒 The Surface Gate needs ${3 - state.pearlsHeld} more tide-pearl${3 - state.pearlsHeld > 1 ? "s" : ""}`, 2.6);
    }
  }
}

// ----------------------------------------------------------------- overlays
function showOverlay(html) {
  overlayCard.innerHTML = html;
  overlay.classList.remove("hidden");
}
function hideOverlay() { overlay.classList.add("hidden"); }

function chartButtons(selected) {
  return `<div class="chart-select">${Reef.CHARTS.map((c, i) => `
    <button class="chart-btn ${i === selected ? "selected" : ""}" data-chart="${i}">
      <b>Chart ${c.numeral}</b><small>${c.name}<br>${c.blurb}</small>
    </button>`).join("")}</div>`;
}

function showTitle() {
  state.mode = "title";
  showOverlay(`
    <div class="kicker">A tide-cartographer's maze</div>
    <h2>REEFCHART</h2>
    <h3>— The Sunken Orchard —</h3>
    <p class="story">Dive the coral maze and <b>chart it as you swim</b> — your tide-chart
    fills in cell by cell. Gather <b>3 tide-pearls</b> to unseal the
    <b>Surface Gate</b>, dodge the jellyfish, ride the currents, and beat par.</p>
    ${chartButtons(state.chartIndex)}
    <button class="big-btn" id="ov-play">🤿 Dive in</button>
    <button class="ghost-btn" id="ov-help">How to play</button>
    <p class="story" style="font-size:13px;color:#8fd0c8">WASD / arrows to swim · click a corridor to chart a course · Shift to dart</p>`);
  overlayCard.querySelectorAll("[data-chart]").forEach((btn) => {
    btn.addEventListener("click", () => { newChart(Number(btn.dataset.chart)); showTitle(); });
  });
  document.getElementById("ov-play").addEventListener("click", startPlaying);
  document.getElementById("ov-help").addEventListener("click", () => showHelp(true));
}

function showHelp(fromTitle) {
  state.mode = "help";
  showOverlay(`
    <div class="kicker">Field notes</div>
    <h2 style="font-size:38px">How to play</h2>
    <div class="help-list">
      🗺 <b>Chart the reef.</b> Dark water is uncharted; your tide-chart (right) fills in as you swim, and the % charted feeds your score.<br>
      🦪 <b>Find 3 tide-pearls</b> in far grottos. Only then does the golden <b>Surface Gate ↑</b> open — its light shaft marks the way out.<br>
      🪼 <b>Jellyfish sting</b> for −1 ♥ (you have 3). Blue <b>currents</b> push you — ride them for speed or fight across them.<br>
      ⏱ The run is <b>timed and counted</b>: beat par, waste few steps, chart more reef, keep your hearts — all of it scores.<br>
      ⌨ <b>WASD/arrows</b> swim · <b>click</b> a charted corridor to auto-swim there · <b>Shift</b> dart (steps ×2) · <b>P</b> pause · <b>R</b> restart · <b>M</b> mute.
    </div>
    <button class="big-btn" id="ov-back">${fromTitle ? "Back" : "Keep swimming"}</button>`);
  document.getElementById("ov-back").addEventListener("click", () => {
    if (fromTitle) showTitle();
    else { state.mode = "playing"; hideOverlay(); }
  });
}

function showPause() {
  state.mode = "paused";
  showOverlay(`
    <div class="kicker">Holding position</div>
    <h2 style="font-size:42px">Paused</h2>
    <p class="story">Chart ${state.chart.numeral} · ${state.chart.name}<br>
    ⏱ ${formatTime(state.elapsed)} · 👣 ${state.steps} steps · 🗺 ${chartedPercent()}% charted · 🦪 ${state.pearlsHeld}/3</p>
    <button class="big-btn" id="ov-resume">Resume</button>
    <button class="ghost-btn" id="ov-restart">Restart chart</button>`);
  document.getElementById("ov-resume").addEventListener("click", () => { state.mode = "playing"; hideOverlay(); });
  document.getElementById("ov-restart").addEventListener("click", () => { newChart(state.chartIndex); startPlaying(); });
}

function scoreBreakdown() {
  const pct = chartedPercent();
  const timeBonus = Math.max(0, Math.round((state.chart.parSeconds - state.elapsed) * 10));
  const rows = [
    ["🦪 Tide-pearls × 3", 900],
    [`🗺 Reef charted ${pct}%`, pct * 6],
    [`♥ Hearts kept × ${state.hearts}`, state.hearts * 150],
    [`⏱ Under par by ${formatTime(Math.max(0, state.chart.parSeconds - state.elapsed))}`, timeBonus],
    [`👣 Steps taken ${state.steps}`, -state.steps * 2],
  ];
  const total = Math.max(0, rows.reduce((sum, r) => sum + r[1], 0));
  const stars = 1 + (state.elapsed <= state.chart.parSeconds ? 1 : 0) + (pct >= 70 ? 1 : 0);
  return { rows, total, stars, pct };
}

function winChart() {
  state.mode = "won";
  Reef.Sound.win();
  const { rows, total, stars, pct } = scoreBreakdown();
  const next = state.chartIndex + 1 < Reef.CHARTS.length;
  showOverlay(`
    <div class="kicker">You surface into the sunlight</div>
    <h2 style="font-size:44px">CHART COMPLETE!</h2>
    <div class="stars">${"★".repeat(stars)}<span class="dim">${"★".repeat(3 - stars)}</span></div>
    <p class="story">Chart ${state.chart.numeral} · ${state.chart.name} — in
    <b>${formatTime(state.elapsed)}</b> (par ${formatTime(state.chart.parSeconds)}),
    <b>${state.steps} steps</b>, <b>${pct}%</b> of the reef charted.</p>
    <div class="score-table">
      ${rows.map((r) => `<div><span>${r[0]}</span><span>${r[1] >= 0 ? "+" : ""}${r[1]}</span></div>`).join("")}
      <div class="total"><span>Final score</span><span>${total}</span></div>
    </div>
    ${next
      ? `<button class="big-btn" id="ov-next">Next chart → ${Reef.CHARTS[state.chartIndex + 1].name}</button>`
      : `<button class="big-btn" id="ov-next">🤿 Dive the deep chart again</button>`}
    <button class="ghost-btn" id="ov-again">Replay</button>`);
  document.getElementById("ov-next").addEventListener("click", () => {
    newChart(next ? state.chartIndex + 1 : state.chartIndex);
    startPlaying();
  });
  document.getElementById("ov-again").addEventListener("click", () => { newChart(state.chartIndex); startPlaying(); });
  updateHud();
}

function loseChart() {
  state.mode = "lost";
  Reef.Sound.lose();
  showOverlay(`
    <div class="kicker">The jellyfish win this dive</div>
    <h2 style="font-size:42px">OUT OF HEARTS</h2>
    <p class="story">You charted <b>${chartedPercent()}%</b> of ${state.chart.name} in
    ${formatTime(state.elapsed)} with ${state.pearlsHeld}/3 tide-pearls.
    The chart remembers — dive again and finish it.</p>
    <button class="big-btn" id="ov-retry">🤿 Dive again</button>
    <button class="ghost-btn" id="ov-title">Charts</button>`);
  document.getElementById("ov-retry").addEventListener("click", () => { newChart(state.chartIndex); startPlaying(); });
  document.getElementById("ov-title").addEventListener("click", () => { newChart(state.chartIndex); showTitle(); });
}

function startPlaying() {
  Reef.Sound.ensure();
  state.mode = "playing";
  hideOverlay();
  toast(`Chart ${state.chart.numeral} — find 3 tide-pearls, then the Surface Gate ↑`, 3);
}

// -------------------------------------------------------------------- input
const KEYMAP = {
  KeyW: "up", ArrowUp: "up", KeyS: "down", ArrowDown: "down",
  KeyA: "left", ArrowLeft: "left", KeyD: "right", ArrowRight: "right",
  ShiftLeft: "dart", ShiftRight: "dart",
};
window.addEventListener("keydown", (event) => {
  if (KEYMAP[event.code]) { heldKeys.add(KEYMAP[event.code]); event.preventDefault(); }
  if (event.code === "KeyM") toggleMute();
  if (event.code === "KeyR" && state.mode !== "title") { newChart(state.chartIndex); startPlaying(); }
  if (event.code === "KeyH") {
    if (state.mode === "playing") showHelp(false);
    else if (state.mode === "help") { state.mode = "playing"; hideOverlay(); }
  }
  if (event.code === "KeyP" || event.code === "Escape") {
    if (state.mode === "playing") showPause();
    else if (state.mode === "paused") { state.mode = "playing"; hideOverlay(); }
  }
  if (event.code === "Enter" && state.mode === "title") startPlaying();
  if (event.code === "Space" && state.mode === "title") { event.preventDefault(); startPlaying(); }
});
window.addEventListener("keyup", (event) => {
  if (KEYMAP[event.code]) heldKeys.delete(KEYMAP[event.code]);
});

reefCanvas.addEventListener("click", (event) => {
  if (state.mode !== "playing") return;
  Reef.Sound.ensure();
  const rect = reefCanvas.getBoundingClientRect();
  const gx = ((event.clientX - rect.left) / rect.width) * reefCanvas.width;
  const gy = ((event.clientY - rect.top) / rect.height) * reefCanvas.height;
  const cellX = Math.floor((gx - state.view.ox) / state.view.cell);
  const cellY = Math.floor((gy - state.view.oy) / state.view.cell);
  if (!Reef.inBounds(state.maze, cellX, cellY)) return;
  if (!state.explored[cellY * state.maze.cols + cellX]) {
    toast("🌑 Uncharted water — swim closer to chart it first", 2.2);
    return;
  }
  const from = playerCell();
  state.route = Reef.findRoute(state.maze, from.x, from.y, cellX, cellY);
  if (state.route.length) toast(`🧭 Course charted — ${state.route.length} cells`, 1.6);
});

function toggleMute() {
  const muted = Reef.Sound.toggleMute();
  document.getElementById("btn-mute").textContent = muted ? "✕" : "♪";
  toast(muted ? "🔇 Sound off" : "♪ Sound on", 1.4);
}
document.getElementById("btn-mute").addEventListener("click", toggleMute);
document.getElementById("btn-help").addEventListener("click", () => {
  if (state.mode === "playing") showHelp(false);
});
document.getElementById("btn-pause").addEventListener("click", () => {
  if (state.mode === "playing") showPause();
  else if (state.mode === "paused") { state.mode = "playing"; hideOverlay(); }
});
document.getElementById("btn-restart").addEventListener("click", () => {
  newChart(state.chartIndex);
  if (state.mode !== "title") startPlaying(); else showTitle();
});

// ------------------------------------------------- screenshot staging (?shot=)
// Stages a real mid-game scene through the same state the game itself
// produces: explored reef along a swum route, pearls held, clock running.
function stageShot(kind) {
  state.frozen = true;
  state.fixedTime = 2.35;
  const maze = state.maze;
  const routeToGate = Reef.findRoute(maze, maze.start.x, maze.start.y, maze.gate.x, maze.gate.y);

  if (kind === "title") { showTitle(); return; }

  // Swim (on paper) most of the way: reveal along the route + pearl detours.
  const revealRoute = (route, radius) => {
    revealAround(maze.start.x + 0.5, maze.start.y + 0.5, radius);
    for (const step of route) revealAround(step.x + 0.5, step.y + 0.5, radius);
  };

  if (kind === "play") {
    const pearlRoute = Reef.findRoute(maze, maze.start.x, maze.start.y, maze.pearls[2].x, maze.pearls[2].y);
    revealRoute(pearlRoute.slice(0, Math.floor(pearlRoute.length * 0.62)), 2.3);
    revealAround(maze.gate.x + 0.5, maze.gate.y + 0.5, 2.1); // glimpsed the gate earlier
    const at = pearlRoute[Math.floor(pearlRoute.length * 0.62)];
    state.player.x = at.x + 0.5; state.player.y = at.y + 0.5;
    state.player.facing = -0.5; state.player.moving = true;
    maze.pearls[0].taken = true; maze.pearls[1].taken = true;
    state.pearlsHeld = 2;
    state.elapsed = 83.4; state.steps = 47; state.hearts = 3;
    state.route = Reef.findRoute(maze, at.x, at.y, maze.gate.x, maze.gate.y).slice(0, 7);
    state.mode = "playing"; hideOverlay();
    toast("🦪 Tide-pearl 2 of 3 — one more grotto to find", 99);
  } else if (kind === "gate") {
    revealRoute(routeToGate, 2.35);
    for (const pearl of maze.pearls) {
      revealRoute(Reef.findRoute(maze, maze.start.x, maze.start.y, pearl.x, pearl.y), 2.0);
      pearl.taken = true;
    }
    state.pearlsHeld = 3;
    const at = routeToGate[Math.max(0, routeToGate.length - 7)];
    state.player.x = at.x + 0.5; state.player.y = at.y + 0.5;
    state.player.facing = Math.atan2(maze.gate.y - at.y, maze.gate.x - at.x);
    state.player.moving = true;
    state.elapsed = 112.7; state.steps = 88; state.hearts = 2;
    state.route = Reef.findRoute(maze, at.x, at.y, maze.gate.x, maze.gate.y);
    state.mode = "playing"; hideOverlay();
    toast("✦ All 3 tide-pearls! The Surface Gate is OPEN ↑", 99);
  } else if (kind === "win") {
    revealRoute(routeToGate, 2.5);
    for (const pearl of maze.pearls) {
      revealRoute(Reef.findRoute(maze, maze.start.x, maze.start.y, pearl.x, pearl.y), 2.2);
      pearl.taken = true;
    }
    state.pearlsHeld = 3;
    state.player.x = maze.gate.x + 0.5; state.player.y = maze.gate.y + 0.5;
    state.elapsed = 84.6; state.steps = 79; state.hearts = 3;
    updateHud();
    winChart();
  }
  // Park a jellyfish in charted water near the action for the camera,
  // a few cells from the diver so both read clearly.
  if (state.jellies.length && kind !== "win") {
    const anchor = routeToGate.find((step) =>
      Math.hypot(step.x + 0.5 - state.player.x, step.y + 0.5 - state.player.y) > 3.2 &&
      state.explored[step.y * maze.cols + step.x]) || routeToGate[0] || maze.start;
    state.jellies[0].x = anchor.x + 0.5; state.jellies[0].y = anchor.y + 0.5;
    revealAround(anchor.x + 0.5, anchor.y + 0.5, 1.6);
  }
  updateHud();
}

// --------------------------------------------------------------------- boot
const params = new URLSearchParams(window.location.search);
newChart(Math.min(Reef.CHARTS.length - 1, Math.max(0, Number(params.get("level") || 0))));
if (params.get("shot")) stageShot(params.get("shot"));
else showTitle();

let lastFrame = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - lastFrame) / 1000);
  lastFrame = now;
  if (!state.frozen) {
    update(dt);
    if (toastEl && performance.now() / 1000 > state.toastUntil) toastEl.classList.add("hidden");
  }
  const t = state.frozen ? state.fixedTime : now / 1000;
  Reef.drawReef(reefCtx, state, t);
  Reef.drawChart(chartCtx, state, t);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
