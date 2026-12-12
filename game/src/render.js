// render.js — all canvas painting: the reef itself (water, sand, coral
// walls, kelp, pearls, the Surface Gate, jellyfish, the diver) and the
// parchment tide-chart that fills in as you explore.
"use strict";
window.Reef = window.Reef || {};

Reef.computeView = function computeView(canvas, maze) {
  const pad = 26;
  const cell = Math.min((canvas.width - pad * 2) / maze.cols, (canvas.height - pad * 2) / maze.rows);
  return {
    cell,
    ox: (canvas.width - cell * maze.cols) / 2,
    oy: (canvas.height - cell * maze.rows) / 2,
  };
};

function px(view, cx) { return view.ox + cx * view.cell; }
function py(view, cy) { return view.oy + cy * view.cell; }

function labelPill(ctx, x, y, text, fill, ink) {
  ctx.font = "800 12px 'Avenir Next','Segoe UI',system-ui,sans-serif";
  const w = ctx.measureText(text).width + 18;
  x = Math.max(w / 2 + 4, Math.min(ctx.canvas.width - w / 2 - 4, x));
  y = Math.max(14, Math.min(ctx.canvas.height - 14, y));
  ctx.fillStyle = fill;
  ctx.beginPath(); ctx.roundRect(x - w / 2, y - 11, w, 22, 11); ctx.fill();
  ctx.fillStyle = ink; ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.fillText(text, x, y + 0.5);
}

// ---------------------------------------------------------------- the reef
Reef.drawReef = function drawReef(ctx, state, t) {
  const { maze, view } = state;
  const W = ctx.canvas.width, H = ctx.canvas.height;

  // Water: sunlit teal above, deep blue below, with slow god-rays.
  const water = ctx.createLinearGradient(0, 0, 0, H);
  water.addColorStop(0, "#1b93a8"); water.addColorStop(0.45, "#0f6d86"); water.addColorStop(1, "#084a63");
  ctx.fillStyle = water; ctx.fillRect(0, 0, W, H);
  ctx.save();
  ctx.globalCompositeOperation = "overlay";
  for (let i = 0; i < 5; i++) {
    const rx = ((i * 197 + Math.sin(t * 0.13 + i) * 26) % (W + 240)) - 120;
    const grad = ctx.createLinearGradient(rx, 0, rx + 150, H);
    grad.addColorStop(0, "rgba(255,246,200,0.30)"); grad.addColorStop(1, "rgba(255,246,200,0)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(rx, 0); ctx.lineTo(rx + 74, 0); ctx.lineTo(rx + 230, H); ctx.lineTo(rx + 60, H);
    ctx.closePath(); ctx.fill();
  }
  ctx.restore();

  // Sandy floor for every cell (the veil below hides the uncharted part).
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      const d = maze.decor[y * maze.cols + x];
      const light = 0.92 + d * 0.14;
      ctx.fillStyle = `rgb(${Math.round(238 * light)},${Math.round(217 * light)},${Math.round(160 * light)})`;
      ctx.fillRect(px(view, x), py(view, y), view.cell + 0.5, view.cell + 0.5);
    }
  }
  // Caustic shimmer on the sand.
  ctx.save(); ctx.globalAlpha = 0.16; ctx.strokeStyle = "#fffbe8"; ctx.lineWidth = 2;
  for (let i = 0; i < 26; i++) {
    const cx = ((i * 173.3) % W) + Math.sin(t * 0.7 + i * 1.7) * 9;
    const cy = ((i * 97.7) % H) + Math.cos(t * 0.55 + i) * 7;
    ctx.beginPath(); ctx.ellipse(cx, cy, 26 + (i % 4) * 9, 8 + (i % 3) * 3, 0.4, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.restore();

  drawCurrents(ctx, state, t);
  drawFloorDecor(ctx, state, t);
  drawWalls(ctx, state, t);
  for (const jelly of state.jellies) drawJelly(ctx, state, jelly, t);
  drawVeil(ctx, state);
  // The way out, the pearls and your charted course shine through the
  // uncharted dark: they are marked, and worth finding.
  drawGate(ctx, state, t);
  drawPearls(ctx, state, t);
  drawRoute(ctx, state, t);
  drawPlayer(ctx, state, t);
  drawBubbles(ctx, state, t);

  // Vignette to seat the scene.
  const vig = ctx.createRadialGradient(W / 2, H / 2, H * 0.42, W / 2, H / 2, H * 0.95);
  vig.addColorStop(0, "rgba(2,24,34,0)"); vig.addColorStop(1, "rgba(2,24,34,0.42)");
  ctx.fillStyle = vig; ctx.fillRect(0, 0, W, H);
};

// Coral-rock walls: thick rounded strokes, pink/orange polyps along them.
function drawWalls(ctx, state, t) {
  const { maze, view } = state;
  const thick = Math.max(7, view.cell * 0.21);
  ctx.lineCap = "round";
  const segments = [];
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      const w = maze.walls[y * maze.cols + x];
      if (w & 1) segments.push([x, y, x + 1, y]);
      if (w & 8) segments.push([x, y, x, y + 1]);
      if (y === maze.rows - 1 && (w & 4)) segments.push([x, y + 1, x + 1, y + 1]);
      if (x === maze.cols - 1 && (w & 2)) segments.push([x + 1, y, x + 1, y + 1]);
    }
  }
  // Shadow pass, rock pass, sunlit rim pass.
  for (const [style, width, dy] of [
    ["rgba(46,32,52,0.45)", thick + 4, 3],
    ["#4a3560", thick, 0],
    ["#6b4d86", thick * 0.62, -thick * 0.16],
  ]) {
    ctx.strokeStyle = style; ctx.lineWidth = width;
    ctx.beginPath();
    for (const s of segments) {
      ctx.moveTo(px(view, s[0]), py(view, s[1]) + dy);
      ctx.lineTo(px(view, s[2]), py(view, s[3]) + dy);
    }
    ctx.stroke();
  }
  // Coral polyps dotted along the walls, seeded per segment.
  for (let i = 0; i < segments.length; i++) {
    const s = segments[i];
    const seed = Math.sin(i * 127.1) * 43758.5453;
    const frac = seed - Math.floor(seed);
    if (frac < 0.42) continue;
    const u = 0.18 + frac * 0.64;
    const cx = px(view, s[0] + (s[2] - s[0]) * u);
    const cy = py(view, s[1] + (s[3] - s[1]) * u) - thick * 0.18;
    const r = 2.4 + frac * 3.4;
    ctx.fillStyle = frac > 0.8 ? "#ff9e5e" : frac > 0.62 ? "#ff7fae" : "#ffb7c9";
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,0.75)";
    ctx.beginPath(); ctx.arc(cx - r * 0.3, cy - r * 0.35, r * 0.32, 0, Math.PI * 2); ctx.fill();
  }
  // Kelp strands swaying at some wall corners.
  ctx.strokeStyle = "rgba(38,148,96,0.85)"; ctx.lineWidth = 3;
  for (let y = 0; y <= maze.rows; y++) {
    for (let x = 0; x <= maze.cols; x++) {
      const seed = Math.sin((x * 31 + y * 57) * 12.9898) * 43758.5453;
      if (seed - Math.floor(seed) < 0.86) continue;
      const bx = px(view, x), by = py(view, y);
      ctx.beginPath(); ctx.moveTo(bx, by);
      ctx.quadraticCurveTo(bx + Math.sin(t * 1.1 + x + y) * 7, by - view.cell * 0.4,
        bx + Math.sin(t * 1.3 + x * 2) * 11, by - view.cell * 0.78);
      ctx.stroke();
    }
  }
}

// Shells and starfish scattered on the sand.
function drawFloorDecor(ctx, state, t) {
  const { maze, view } = state;
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      const d = maze.decor[y * maze.cols + x];
      if (d < 0.78) continue;
      const cx = px(view, x + 0.22 + (d - 0.78) * 2.4);
      const cy = py(view, y + 0.72);
      if (d > 0.93) { // starfish
        ctx.fillStyle = "#ff9e5e";
        ctx.beginPath();
        for (let k = 0; k < 10; k++) {
          const ang = (k / 10) * Math.PI * 2 - Math.PI / 2;
          const r = k % 2 ? view.cell * 0.07 : view.cell * 0.16;
          const vx = cx + Math.cos(ang) * r, vy = cy + Math.sin(ang) * r;
          if (k === 0) ctx.moveTo(vx, vy); else ctx.lineTo(vx, vy);
        }
        ctx.closePath(); ctx.fill();
      } else { // shell
        ctx.fillStyle = "#fff1e0";
        ctx.beginPath(); ctx.arc(cx, cy, view.cell * 0.11, Math.PI, 0); ctx.fill();
        ctx.strokeStyle = "#e8a87c"; ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.arc(cx, cy, view.cell * 0.07, Math.PI, 0); ctx.stroke();
      }
    }
  }
}

// Current tiles: translucent blue wash with drifting chevrons.
function drawCurrents(ctx, state, t) {
  const { maze, view } = state;
  for (const [index, dir] of maze.currents) {
    const x = index % maze.cols, y = (index / maze.cols) | 0;
    ctx.fillStyle = "rgba(64,170,230,0.30)";
    ctx.fillRect(px(view, x) + 2, py(view, y) + 2, view.cell - 4, view.cell - 4);
    ctx.strokeStyle = "rgba(230,250,255,0.9)"; ctx.lineWidth = 2.6; ctx.lineCap = "round";
    for (let k = 0; k < 2; k++) {
      const slide = ((t * 0.55 + k * 0.5) % 1 - 0.5) * view.cell * 0.55;
      const cx = px(view, x + 0.5) + dir.dx * slide;
      const cy = py(view, y + 0.5) + dir.dy * slide;
      const s = view.cell * 0.17, ox = dir.dy * s, oy = dir.dx * s;
      ctx.beginPath();
      ctx.moveTo(cx - dir.dx * s - ox, cy - dir.dy * s - oy);
      ctx.lineTo(cx + dir.dx * s, cy + dir.dy * s);
      ctx.lineTo(cx - dir.dx * s + ox, cy - dir.dy * s + oy);
      ctx.stroke();
    }
  }
}

// The dotted course charted by a click.
function drawRoute(ctx, state, t) {
  if (!state.route.length) return;
  const { view } = state;
  ctx.fillStyle = "rgba(255,240,190,0.95)";
  let prev = { x: state.player.x, y: state.player.y };
  for (const step of state.route) {
    const target = { x: step.x + 0.5, y: step.y + 0.5 };
    const dist = Math.hypot(target.x - prev.x, target.y - prev.y);
    const dots = Math.max(1, Math.round(dist * 3));
    for (let i = 1; i <= dots; i++) {
      const u = i / (dots + 0.5);
      const pulse = 2.6 + Math.sin(t * 6 - (prev.x + prev.y) * 2 - i) * 0.9;
      ctx.beginPath();
      ctx.arc(px(view, prev.x + (target.x - prev.x) * u), py(view, prev.y + (target.y - prev.y) * u), pulse, 0, Math.PI * 2);
      ctx.fill();
    }
    prev = target;
  }
  const end = state.route[state.route.length - 1];
  ctx.strokeStyle = "#ffe9b0"; ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.arc(px(view, end.x + 0.5), py(view, end.y + 0.5), view.cell * 0.3, 0, Math.PI * 2); ctx.stroke();
}

// The Surface Gate: a golden arch with a shaft of light to the surface.
function drawGate(ctx, state, t) {
  const { maze, view } = state;
  const gx = px(view, maze.gate.x + 0.5), gy = py(view, maze.gate.y + 0.5);
  const open = state.pearlsHeld >= 3;
  const seen = state.explored[maze.gate.y * maze.cols + maze.gate.x];
  // Light shaft (drawn even through the veil — it is worth finding).
  const shaft = ctx.createLinearGradient(0, 0, 0, gy);
  shaft.addColorStop(0, open ? "rgba(255,244,190,0.55)" : "rgba(210,240,255,0.30)");
  shaft.addColorStop(1, "rgba(255,244,190,0.05)");
  ctx.fillStyle = shaft;
  ctx.beginPath();
  ctx.moveTo(gx - view.cell * 0.34, gy); ctx.lineTo(gx - view.cell * 0.62, 0);
  ctx.lineTo(gx + view.cell * 0.62, 0); ctx.lineTo(gx + view.cell * 0.34, gy);
  ctx.closePath(); ctx.fill();
  // Glow pool.
  const glow = ctx.createRadialGradient(gx, gy, 2, gx, gy, view.cell * 1.15);
  glow.addColorStop(0, open ? "rgba(140,255,180,0.65)" : "rgba(255,217,77,0.5)");
  glow.addColorStop(1, "rgba(255,217,77,0)");
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(gx, gy, view.cell * 1.15, 0, Math.PI * 2); ctx.fill();
  // Arch.
  const w = view.cell * 0.36, h = view.cell * 0.46;
  ctx.strokeStyle = open ? "#37e08b" : "#f2c14e"; ctx.lineWidth = Math.max(5, view.cell * 0.13); ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(gx - w, gy + h * 0.72);
  ctx.lineTo(gx - w, gy - h * 0.25);
  ctx.arc(gx, gy - h * 0.25, w, Math.PI, 0);
  ctx.lineTo(gx + w, gy + h * 0.72);
  ctx.stroke();
  // Rising bubbles / sparkle inside the arch.
  ctx.fillStyle = "rgba(255,255,255,0.9)";
  for (let i = 0; i < 5; i++) {
    const u = (t * 0.35 + i * 0.21) % 1;
    ctx.beginPath();
    ctx.arc(gx + Math.sin(i * 2.4 + t * 2) * w * 0.45, gy + h * 0.6 - u * h * 1.5, 2 + u * 2.4, 0, Math.PI * 2);
    ctx.fill();
  }
  if (!open) { // padlock of pearl-light
    ctx.fillStyle = "#8a5a10";
    ctx.beginPath(); ctx.roundRect(gx - 8, gy - 2, 16, 14, 3); ctx.fill();
    ctx.strokeStyle = "#8a5a10"; ctx.lineWidth = 3.4;
    ctx.beginPath(); ctx.arc(gx, gy - 2, 6, Math.PI, 0); ctx.stroke();
    ctx.fillStyle = "#ffe9b0";
    ctx.beginPath(); ctx.arc(gx, gy + 5, 2.6, 0, Math.PI * 2); ctx.fill();
  }
  const label = open ? "↑ SURFACE GATE · OPEN" : `↑ SURFACE GATE · ${state.pearlsHeld}/3 PEARLS`;
  const labelY = maze.gate.y <= 1 ? gy + view.cell * 0.92 : gy - view.cell * 0.78;
  labelPill(ctx, gx, labelY, label,
    open ? "rgba(16,120,66,0.92)" : "rgba(70,46,4,0.88)", "#fff7dd");
  if (!seen) { /* the shaft + label still mark the way out */ }
}

// Tide-pearls in glowing shells.
function drawPearls(ctx, state, t) {
  const { maze, view } = state;
  maze.pearls.forEach((pearl, i) => {
    if (pearl.taken) return;
    ctx.save();
    if (!state.explored[pearl.y * maze.cols + pearl.x]) ctx.globalAlpha = 0.45; // a glimmer in the dark
    const cx = px(view, pearl.x + 0.5), cy = py(view, pearl.y + 0.55);
    const bob = Math.sin(t * 2 + i * 2.1) * 2.2;
    const glow = ctx.createRadialGradient(cx, cy + bob, 1, cx, cy + bob, view.cell * 0.62);
    glow.addColorStop(0, "rgba(255,200,230,0.75)"); glow.addColorStop(1, "rgba(255,200,230,0)");
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(cx, cy + bob, view.cell * 0.62, 0, Math.PI * 2); ctx.fill();
    // Shell halves.
    ctx.fillStyle = "#f7c8d8";
    ctx.beginPath(); ctx.ellipse(cx, cy + view.cell * 0.13 + bob, view.cell * 0.3, view.cell * 0.15, 0, 0, Math.PI); ctx.fill();
    ctx.fillStyle = "#e58bb0";
    ctx.beginPath(); ctx.ellipse(cx, cy + view.cell * 0.1 + bob, view.cell * 0.3, view.cell * 0.3, 0, Math.PI, Math.PI * 2); ctx.fill();
    // The pearl.
    const pr = view.cell * (0.17 + Math.sin(t * 3 + i) * 0.015);
    const pearlGrad = ctx.createRadialGradient(cx - pr * 0.4, cy + bob - pr * 0.4, 1, cx, cy + bob, pr);
    pearlGrad.addColorStop(0, "#ffffff"); pearlGrad.addColorStop(0.6, "#ffe3f0"); pearlGrad.addColorStop(1, "#f2a7c8");
    ctx.fillStyle = pearlGrad;
    ctx.beginPath(); ctx.arc(cx, cy + bob, pr, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  });
}

// A drifting jellyfish: translucent bell, trailing tentacles.
function drawJelly(ctx, state, jelly, t) {
  const { view } = state;
  const cx = px(view, jelly.x), cy = py(view, jelly.y);
  const pulse = 1 + Math.sin(t * 3.2 + jelly.phase) * 0.09;
  const r = view.cell * 0.3 * pulse;
  ctx.save();
  ctx.strokeStyle = "rgba(255,143,208,0.75)"; ctx.lineWidth = 2.2; ctx.lineCap = "round";
  for (let k = -2; k <= 2; k++) {
    ctx.beginPath();
    ctx.moveTo(cx + k * r * 0.36, cy + r * 0.25);
    ctx.quadraticCurveTo(
      cx + k * r * 0.36 + Math.sin(t * 4 + k + jelly.phase) * 5, cy + r * 0.95,
      cx + k * r * 0.3 + Math.sin(t * 3 + k * 1.4) * 7, cy + r * 1.55);
    ctx.stroke();
  }
  const bell = ctx.createRadialGradient(cx - r * 0.3, cy - r * 0.45, 1, cx, cy, r * 1.25);
  bell.addColorStop(0, "rgba(255,225,245,0.95)");
  bell.addColorStop(0.55, "rgba(255,143,208,0.82)");
  bell.addColorStop(1, "rgba(214,74,160,0.75)");
  ctx.fillStyle = bell;
  ctx.beginPath(); ctx.arc(cx, cy, r, Math.PI, 0);
  ctx.quadraticCurveTo(cx + r * 0.6, cy + r * 0.42, cx, cy + r * 0.3);
  ctx.quadraticCurveTo(cx - r * 0.6, cy + r * 0.42, cx - r, cy);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = "rgba(120,20,80,0.85)";
  ctx.beginPath(); ctx.arc(cx - r * 0.34, cy - r * 0.28, 2.2, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(cx + r * 0.34, cy - r * 0.28, 2.2, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

// Uncharted water: a deep veil. Explored-but-distant cells dim a little.
function drawVeil(ctx, state) {
  const { maze, view } = state;
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      const index = y * maze.cols + x;
      const distToPlayer = Math.hypot(x + 0.5 - state.player.x, y + 0.5 - state.player.y);
      if (!state.explored[index]) {
        ctx.fillStyle = "rgba(4,38,58,0.86)";
        ctx.fillRect(px(view, x) - 0.5, py(view, y) - 0.5, view.cell + 1, view.cell + 1);
      } else if (distToPlayer > 2.7) {
        ctx.fillStyle = "rgba(6,52,74,0.30)";
        ctx.fillRect(px(view, x) - 0.5, py(view, y) - 0.5, view.cell + 1, view.cell + 1);
      }
    }
  }
  // Lamp-light around the diver.
  const lx = px(view, state.player.x), ly = py(view, state.player.y);
  const lamp = ctx.createRadialGradient(lx, ly, 4, lx, ly, view.cell * 2.9);
  lamp.addColorStop(0, "rgba(255,244,200,0.34)"); lamp.addColorStop(1, "rgba(255,244,200,0)");
  ctx.fillStyle = lamp;
  ctx.beginPath(); ctx.arc(lx, ly, view.cell * 2.9, 0, Math.PI * 2); ctx.fill();
  // Dive-point buoy label at the start.
  if (state.explored[maze.start.y * maze.cols + maze.start.x]) {
    labelPill(ctx, px(view, maze.start.x + 0.5), py(view, maze.start.y + 0.5) - view.cell * 0.52,
      "⚓ DIVE POINT", "rgba(6,52,74,0.85)", "#c4e6e0");
  }
}

// The tide-cartographer: brass helmet, teal suit, kicking flippers.
function drawPlayer(ctx, state, t) {
  const { view } = state;
  const p = state.player;
  if (state.invulnerableUntil > state.elapsed && Math.floor(t * 9) % 2 === 0) return; // sting blink
  const cx = px(view, p.x), cy = py(view, p.y) + Math.sin(t * 2.6) * 1.6;
  const r = view.cell * 0.3;
  const facing = p.facing; // radians
  ctx.save();
  ctx.translate(cx, cy);
  // Soft shadow on the sand.
  ctx.fillStyle = "rgba(60,44,20,0.30)";
  ctx.beginPath(); ctx.ellipse(2, r * 0.95, r * 0.95, r * 0.34, 0, 0, Math.PI * 2); ctx.fill();
  ctx.rotate(facing);
  // Flippers kicking behind.
  const kick = Math.sin(t * (p.moving ? 11 : 3)) * 0.5;
  ctx.fillStyle = "#f0a92e";
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.translate(-r * 0.95, side * r * 0.42);
    ctx.rotate(side * (0.35 + kick * side));
    ctx.beginPath(); ctx.ellipse(-r * 0.42, 0, r * 0.52, r * 0.2, 0, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
  // Body (teal diving suit).
  ctx.fillStyle = "#14707f";
  ctx.beginPath(); ctx.ellipse(-r * 0.28, 0, r * 0.78, r * 0.52, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#1b93a8";
  ctx.beginPath(); ctx.ellipse(-r * 0.34, -r * 0.16, r * 0.6, r * 0.32, -0.2, 0, Math.PI * 2); ctx.fill();
  // Air tank.
  ctx.fillStyle = "#cfd8dc";
  ctx.beginPath(); ctx.roundRect(-r * 0.95, -r * 0.2, r * 0.72, r * 0.4, r * 0.2); ctx.fill();
  // Arms.
  ctx.strokeStyle = "#14707f"; ctx.lineWidth = r * 0.3; ctx.lineCap = "round";
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(r * 0.18, side * r * 0.44);
    ctx.lineTo(r * 0.62, side * r * (0.72 + Math.sin(t * 5 + side) * 0.08));
    ctx.stroke();
  }
  // Brass helmet.
  const helm = ctx.createRadialGradient(r * 0.28, -r * 0.3, 1, r * 0.42, 0, r * 0.72);
  helm.addColorStop(0, "#ffe9b0"); helm.addColorStop(0.55, "#f2c14e"); helm.addColorStop(1, "#b97f26");
  ctx.fillStyle = helm;
  ctx.beginPath(); ctx.arc(r * 0.42, 0, r * 0.62, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = "#7c5514"; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(r * 0.42, 0, r * 0.62, 0, Math.PI * 2); ctx.stroke();
  // Porthole with the cartographer's face.
  ctx.fillStyle = "#bfeef5";
  ctx.beginPath(); ctx.arc(r * 0.58, 0, r * 0.36, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = "#7c5514"; ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.arc(r * 0.58, 0, r * 0.36, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = "#5d3f0a";
  ctx.beginPath(); ctx.arc(r * 0.66, -r * 0.1, 2.1, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(r * 0.66, r * 0.12, 2.1, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  // Name tag so the eye finds the diver at a glance.
  labelPill(ctx, cx, cy - r - 14, "YOU · tide-cartographer", "rgba(70,46,4,0.85)", "#ffe9b0");
}

// Ambient rising bubbles.
function drawBubbles(ctx, state, t) {
  const W = ctx.canvas.width, H = ctx.canvas.height;
  ctx.strokeStyle = "rgba(230,250,255,0.55)"; ctx.lineWidth = 1.4;
  for (let i = 0; i < 34; i++) {
    const seed = Math.sin(i * 91.7) * 43758.5453;
    const frac = seed - Math.floor(seed);
    const bx = frac * W + Math.sin(t * 1.4 + i * 2.2) * 8;
    const by = H - ((frac * 977 + t * (16 + frac * 22)) % (H + 30));
    ctx.beginPath(); ctx.arc(bx, by, 1.6 + frac * 3.6, 0, Math.PI * 2); ctx.stroke();
  }
}

// ------------------------------------------------------- the parchment chart
Reef.drawChart = function drawChart(ctx, state, t) {
  const { maze } = state;
  const W = ctx.canvas.width, H = ctx.canvas.height;
  const parchment = ctx.createLinearGradient(0, 0, W, H);
  parchment.addColorStop(0, "#f3e2b3"); parchment.addColorStop(1, "#e3c98d");
  ctx.fillStyle = parchment; ctx.fillRect(0, 0, W, H);

  const pad = 14;
  const cell = Math.min((W - pad * 2) / maze.cols, (H - pad * 2) / maze.rows);
  const ox = (W - cell * maze.cols) / 2, oy = (H - cell * maze.rows) / 2;
  const cx = (x) => ox + x * cell, cy = (y) => oy + y * cell;

  // Uncharted sea.
  ctx.fillStyle = "#175d75";
  ctx.fillRect(ox, oy, cell * maze.cols, cell * maze.rows);
  ctx.strokeStyle = "rgba(180,230,235,0.35)"; ctx.lineWidth = 1.2;
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      if (state.explored[y * maze.cols + x]) continue;
      if ((x + y) % 3 !== 0) continue;
      ctx.beginPath();
      ctx.arc(cx(x + 0.5), cy(y + 0.62), cell * 0.26, Math.PI * 1.08, Math.PI * 1.92);
      ctx.stroke();
    }
  }
  // Charted corridors in ink and sand.
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      if (!state.explored[y * maze.cols + x]) continue;
      ctx.fillStyle = "#f7ecc8";
      ctx.fillRect(cx(x), cy(y), cell + 0.5, cell + 0.5);
    }
  }
  ctx.strokeStyle = "#6b4a1f"; ctx.lineWidth = Math.max(1.6, cell * 0.14); ctx.lineCap = "round";
  ctx.beginPath();
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      if (!state.explored[y * maze.cols + x]) continue;
      const w = maze.walls[y * maze.cols + x];
      if (w & 1) { ctx.moveTo(cx(x), cy(y)); ctx.lineTo(cx(x + 1), cy(y)); }
      if (w & 8) { ctx.moveTo(cx(x), cy(y)); ctx.lineTo(cx(x), cy(y + 1)); }
      if (w & 4) { ctx.moveTo(cx(x), cy(y + 1)); ctx.lineTo(cx(x + 1), cy(y + 1)); }
      if (w & 2) { ctx.moveTo(cx(x + 1), cy(y)); ctx.lineTo(cx(x + 1), cy(y + 1)); }
    }
  }
  ctx.stroke();
  // Frame.
  ctx.strokeStyle = "#8a5a10"; ctx.lineWidth = 2.4;
  ctx.strokeRect(ox - 3, oy - 3, cell * maze.cols + 6, cell * maze.rows + 6);

  const dot = (x, y, r, fill, ring) => {
    ctx.fillStyle = fill;
    ctx.beginPath(); ctx.arc(cx(x), cy(y), r, 0, Math.PI * 2); ctx.fill();
    if (ring) { ctx.strokeStyle = ring; ctx.lineWidth = 1.6; ctx.stroke(); }
  };
  // Pearls + gate only once charted; jellyfish where charted.
  for (const pearl of maze.pearls) {
    if (pearl.taken || !state.explored[pearl.y * maze.cols + pearl.x]) continue;
    dot(pearl.x + 0.5, pearl.y + 0.5, Math.max(3.4, cell * 0.24), "#ff5fa8", "#ffffff");
  }
  if (state.explored[maze.gate.y * maze.cols + maze.gate.x]) {
    const gx = cx(maze.gate.x + 0.5), gy = cy(maze.gate.y + 0.5), r = Math.max(5, cell * 0.36);
    ctx.fillStyle = state.pearlsHeld >= 3 ? "#1fae5f" : "#f2c14e";
    ctx.beginPath();
    ctx.moveTo(gx, gy - r); ctx.lineTo(gx + r, gy); ctx.lineTo(gx, gy + r); ctx.lineTo(gx - r, gy);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = "#5d3f0a"; ctx.lineWidth = 1.6; ctx.stroke();
    ctx.font = "800 10px 'Avenir Next','Segoe UI',system-ui,sans-serif";
    ctx.fillStyle = "#5d3f0a"; ctx.textAlign = "center";
    ctx.fillText("GATE ↑", gx, Math.max(oy + 11, gy - r - 4));
  }
  for (const jelly of state.jellies) {
    const jx = Math.floor(jelly.x), jy = Math.floor(jelly.y);
    if (!state.explored[jy * maze.cols + jx]) continue;
    dot(jelly.x, jelly.y, Math.max(2.6, cell * 0.17), "#ff8fd0", "rgba(255,255,255,0.8)");
  }
  // The diver: a pulsing gold star.
  const pulse = 1 + Math.sin(t * 4) * 0.18;
  dot(state.player.x, state.player.y, Math.max(4.4, cell * 0.3) * pulse, "#ffd94d", "#7c5514");
  dot(state.player.x, state.player.y, Math.max(1.8, cell * 0.12), "#7c5514");

  // Compass rose.
  const roseX = W - 30, roseY = 30;
  ctx.save(); ctx.translate(roseX, roseY);
  ctx.fillStyle = "rgba(243,226,179,0.9)";
  ctx.beginPath(); ctx.arc(0, 0, 19, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = "#8a5a10"; ctx.lineWidth = 1.6; ctx.stroke();
  for (let k = 0; k < 4; k++) {
    ctx.save(); ctx.rotate((k * Math.PI) / 2);
    ctx.fillStyle = k === 0 ? "#c0392b" : "#8a5a10";
    ctx.beginPath(); ctx.moveTo(0, -16); ctx.lineTo(4.4, 0); ctx.lineTo(-4.4, 0); ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  ctx.fillStyle = "#5d3f0a"; ctx.font = "800 10px sans-serif"; ctx.textAlign = "center";
  ctx.fillText("N", 0, -21);
  ctx.restore();
};
