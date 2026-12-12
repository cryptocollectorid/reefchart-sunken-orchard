// main.ts — REEFCHART hand-in program (Node 22, standard library only).
//
// Copies game/ and screenshots/ from beside this file into the output
// directory (/output in the grader, MAKEFUN_OUTPUT_DIR elsewhere) and
// writes dossier.json there with buildDossier from vendor/makefun-game.ts,
// under the same caps the gate scorer applies. Both runs write identical
// bytes: the dossier is a pure function of the copied files.
//
// Local check:  mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildDossier, DossierError, type DossierCaps } from "./vendor/makefun-game.ts";

const here = fileURLToPath(new URL(".", import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";

// The gate's caps: dossier text 160 KiB; 3-4 screenshots of at most
// 256 KiB each; game/ at most 993 entries and 48 MiB, paths <= 1000 bytes.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function fail(message: string): never {
  console.error(`main.ts: ${message}`);
  process.exit(1);
}

// Sanity-check the entry before copying anything, so a broken repo fails
// here with a plain message instead of inside the dossier builder.
const gameDir = join(here, "game");
const shotsDir = join(here, "screenshots");
if (!existsSync(join(gameDir, "index.html"))) fail("game/index.html is missing");
const shots = existsSync(shotsDir)
  ? readdirSync(shotsDir).filter((name) => !name.startsWith(".")).sort()
  : [];
if (shots.length < 3 || shots.length > 4) {
  fail(`screenshots/ must hold 3 or 4 images, found ${shots.length}`);
}
for (const shot of shots) {
  const bytes = statSync(join(shotsDir, shot)).size;
  if (bytes > 262144) fail(`screenshots/${shot} is ${bytes} bytes, over the 256 KiB cap`);
}

mkdirSync(out, { recursive: true });
cpSync(gameDir, join(out, "game"), { recursive: true });
mkdirSync(join(out, "screenshots"), { recursive: true });
cpSync(shotsDir, join(out, "screenshots"), { recursive: true });

try {
  const dossier = buildDossier(out, caps);
  writeFileSync(join(out, "dossier.json"), dossier);
  console.log(
    `REEFCHART: copied game/ + ${shots.length} screenshots (${shots.join(", ")}) ` +
    `to ${out}; dossier.json is ${dossier.length} bytes.`,
  );
} catch (err) {
  if (err instanceof DossierError) fail(`buildDossier refuses this entry: ${err.message}`);
  throw err;
}
