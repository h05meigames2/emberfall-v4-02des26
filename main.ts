// EMBERFALL v4 — make.fun entrypoint.
// Copies game/ and screenshots/ from this repository into /output (or
// $MAKEFUN_OUTPUT_DIR outside the grader) and writes /output/dossier.json
// with buildDossier from vendor/makefun-game.ts. Node 22, stdlib only.

import { buildDossier } from './vendor/makefun-game.ts';
import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)));
const outputDir = resolve(process.env.MAKEFUN_OUTPUT_DIR || '/output');

function copyIntoOutput(name: string): void {
  const source = join(repoRoot, name);
  if (!existsSync(source) || !statSync(source).isDirectory()) {
    throw new Error(`EMBERFALL v4 main.ts: missing directory ${name}/ in the repository`);
  }
  cpSync(source, join(outputDir, name), { recursive: true, dereference: true });
}

function listFiles(dir: string, base: string): string[] {
  const found: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    const full = join(dir, entry.name);
    const rel = base ? `${base}/${entry.name}` : entry.name;
    if (entry.isDirectory()) found.push(...listFiles(full, rel));
    else if (entry.isFile()) found.push(rel);
  }
  return found;
}

function main(): void {
  mkdirSync(outputDir, { recursive: true });
  // Never remove the output dir itself; clear only the entries inside it.
  for (const entry of readdirSync(outputDir)) {
    rmSync(join(outputDir, entry), { recursive: true, force: true });
  }

  copyIntoOutput('game');
  copyIntoOutput('screenshots');

  const dossier = buildDossier(outputDir, {
    text_max_bytes: 163840,
    screenshots: { max: 4, max_bytes: 262144 },
    game_max_files: 993,
    game_max_bytes: 50331648,
  });
  writeFileSync(join(outputDir, 'dossier.json'), dossier);

  const gameFiles = listFiles(join(outputDir, 'game'), 'game');
  const shotFiles = listFiles(join(outputDir, 'screenshots'), 'screenshots');
  console.log(`EMBERFALL v4: wrote ${outputDir}`);
  console.log(`  game files: ${gameFiles.length} (${gameFiles.join(', ')})`);
  console.log(`  screenshots: ${shotFiles.length} (${shotFiles.join(', ')})`);
  console.log(`  dossier.json: ${dossier.length} bytes`);
}

main();
