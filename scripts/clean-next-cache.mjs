#!/usr/bin/env node
// Nettoie les caches de build locaux (cross-platform, sans rm -rf).
//
// Utilisé par les scripts "dev:clean" et "build:clean" de package.json.

import { existsSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';

const TARGETS = ['.next', '.turbo', 'node_modules/.cache'];

const root = process.cwd();
let removed = 0;

for (const target of TARGETS) {
  const path = resolve(root, target);
  if (!existsSync(path)) continue;
  rmSync(path, { recursive: true, force: true });
  console.log(`[clean-next-cache] ${target} supprimé`);
  removed += 1;
}

if (removed === 0) {
  console.log('[clean-next-cache] Aucun cache à nettoyer.');
}
