// maze.js — coral-maze generation (recursive backtracker + braiding),
// breadth-first routes for click-to-swim, and placement of pearls, the
// Surface Gate, currents and jellyfish.
"use strict";
window.Reef = window.Reef || {};

// Wall bits per cell.
Reef.WALL = { N: 1, E: 2, S: 4, W: 8 };
Reef.DIRS = [
  { dx: 0, dy: -1, wall: 1, opposite: 4, name: "N" },
  { dx: 1, dy: 0, wall: 2, opposite: 8, name: "E" },
  { dx: 0, dy: 1, wall: 4, opposite: 1, name: "S" },
  { dx: -1, dy: 0, wall: 8, opposite: 2, name: "W" },
];

Reef.cellIndex = function cellIndex(maze, x, y) { return y * maze.cols + x; };
Reef.inBounds = function inBounds(maze, x, y) {
  return x >= 0 && y >= 0 && x < maze.cols && y < maze.rows;
};

// Carve a perfect maze, then knock out a few extra walls ("braiding") so
// the reef has loops: a wrong turn costs time, never a dead restart.
Reef.generateMaze = function generateMaze(chart) {
  const rng = Reef.makeRng(Reef.hashSeed(chart.seed));
  const cols = chart.cols, rows = chart.rows;
  const walls = new Uint8Array(cols * rows).fill(15);
  const visited = new Uint8Array(cols * rows);
  const stack = [[0, rows - 1]];
  visited[(rows - 1) * cols] = 1;
  while (stack.length) {
    const top = stack[stack.length - 1];
    const x = top[0], y = top[1];
    const options = [];
    for (const d of Reef.DIRS) {
      const nx = x + d.dx, ny = y + d.dy;
      if (nx >= 0 && ny >= 0 && nx < cols && ny < rows && !visited[ny * cols + nx]) {
        options.push(d);
      }
    }
    if (!options.length) { stack.pop(); continue; }
    const d = options[Reef.rngInt(rng, options.length)];
    const nx = x + d.dx, ny = y + d.dy;
    walls[y * cols + x] &= ~d.wall;
    walls[ny * cols + nx] &= ~d.opposite;
    visited[ny * cols + nx] = 1;
    stack.push([nx, ny]);
  }
  // Braid: remove some interior walls to open loops.
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      for (const d of [Reef.DIRS[1], Reef.DIRS[2]]) { // E and S only, once per wall
        const nx = x + d.dx, ny = y + d.dy;
        if (nx >= cols || ny >= rows) continue;
        if ((walls[y * cols + x] & d.wall) && rng() < chart.braid) {
          walls[y * cols + x] &= ~d.wall;
          walls[ny * cols + nx] &= ~d.opposite;
        }
      }
    }
  }
  const maze = { cols, rows, walls, rng };
  Reef.placeFeatures(maze, chart);
  return maze;
};

// Breadth-first distances + parent map from a start cell.
Reef.bfs = function bfs(maze, sx, sy) {
  const dist = new Int32Array(maze.cols * maze.rows).fill(-1);
  const parent = new Int32Array(maze.cols * maze.rows).fill(-1);
  const queue = [sy * maze.cols + sx];
  dist[queue[0]] = 0;
  for (let head = 0; head < queue.length; head++) {
    const cur = queue[head];
    const x = cur % maze.cols, y = (cur / maze.cols) | 0;
    for (const d of Reef.DIRS) {
      if (maze.walls[cur] & d.wall) continue;
      const nx = x + d.dx, ny = y + d.dy;
      if (!Reef.inBounds(maze, nx, ny)) continue;
      const ni = ny * maze.cols + nx;
      if (dist[ni] !== -1) continue;
      dist[ni] = dist[cur] + 1;
      parent[ni] = cur;
      queue.push(ni);
    }
  }
  return { dist, parent };
};

// Shortest open route between two cells, as a list of {x, y} (start excluded).
Reef.findRoute = function findRoute(maze, sx, sy, tx, ty) {
  const { dist, parent } = Reef.bfs(maze, sx, sy);
  const target = ty * maze.cols + tx;
  if (dist[target] < 0) return [];
  const route = [];
  let cur = target;
  while (cur !== -1 && cur !== sy * maze.cols + sx) {
    route.push({ x: cur % maze.cols, y: (cur / maze.cols) | 0 });
    cur = parent[cur];
  }
  return route.reverse();
};

// Start bottom-left. The Surface Gate is the farthest reachable cell.
// Pearls sit in far dead-ends spread across the reef, so charting matters.
Reef.placeFeatures = function placeFeatures(maze, chart) {
  const rng = maze.rng;
  maze.start = { x: 0, y: maze.rows - 1 };
  const fromStart = Reef.bfs(maze, maze.start.x, maze.start.y);
  let gate = maze.start, best = -1;
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      const d = fromStart.dist[y * maze.cols + x];
      if (d > best) { best = d; gate = { x, y }; }
    }
  }
  maze.gate = gate;
  maze.gateDistance = best;

  // Dead ends (3 walls) make natural pearl grottos.
  const deadEnds = [], openCells = [];
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      if ((x === maze.start.x && y === maze.start.y) || (x === gate.x && y === gate.y)) continue;
      const w = maze.walls[y * maze.cols + x];
      const wallCount = (w & 1 ? 1 : 0) + (w & 2 ? 1 : 0) + (w & 4 ? 1 : 0) + (w & 8 ? 1 : 0);
      const cell = { x, y, dist: fromStart.dist[y * maze.cols + x] };
      openCells.push(cell);
      if (wallCount === 3) deadEnds.push(cell);
    }
  }
  Reef.shuffle(rng, deadEnds);
  deadEnds.sort((a, b) => b.dist - a.dist);
  const pearls = [];
  for (const cell of deadEnds) {
    if (pearls.length >= 3) break;
    if (pearls.some((p) => Math.abs(p.x - cell.x) + Math.abs(p.y - cell.y) < 5)) continue;
    pearls.push({ x: cell.x, y: cell.y, taken: false });
  }
  // Top up from far open cells if the reef has too few grottos.
  openCells.sort((a, b) => b.dist - a.dist);
  for (const cell of openCells) {
    if (pearls.length >= 3) break;
    if (pearls.some((p) => p.x === cell.x && p.y === cell.y)) continue;
    pearls.push({ x: cell.x, y: cell.y, taken: false });
  }
  maze.pearls = pearls;

  // Currents: floor tiles that push the swimmer one way.
  const shuffled = Reef.shuffle(rng, openCells.slice());
  maze.currents = new Map();
  for (const cell of shuffled) {
    if (maze.currents.size >= chart.currents) break;
    if (cell.dist < 4) continue;
    if (pearls.some((p) => p.x === cell.x && p.y === cell.y)) continue;
    const open = Reef.DIRS.filter((d) => !(maze.walls[cell.y * maze.cols + cell.x] & d.wall));
    if (!open.length) continue;
    const d = open[Reef.rngInt(rng, open.length)];
    maze.currents.set(cell.y * maze.cols + cell.x, d);
  }

  // Jellyfish spawn far from the start and drift the corridors.
  maze.jellySpawns = [];
  for (const cell of shuffled) {
    if (maze.jellySpawns.length >= chart.jellies) break;
    if (cell.dist < Math.floor(best * 0.45)) continue;
    if (maze.jellySpawns.some((j) => Math.abs(j.x - cell.x) + Math.abs(j.y - cell.y) < 4)) continue;
    maze.jellySpawns.push({ x: cell.x, y: cell.y });
  }

  // Decoration seeds per cell (coral, kelp, shells) — stable across frames.
  maze.decor = new Float32Array(maze.cols * maze.rows);
  for (let i = 0; i < maze.decor.length; i++) maze.decor[i] = rng();
};
