#!/usr/bin/env node
// Garde-fou du serveur de développement : échoue vite quand l'environnement
// local est incomplet, au lieu d'une erreur Supabase / paiement en cours de run.
//
// Utilisé par les scripts "dev", "dev:turbo" et "dev:clean" de package.json.

import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const REQUIRED_VARS = ['NEXT_PUBLIC_SUPABASE_URL', 'NEXT_PUBLIC_SUPABASE_ANON_KEY'];

/** Lit un fichier .env sans dépendance externe (pas de dotenv installé). */
function readEnvFile(filePath) {
  const values = {};
  if (!existsSync(filePath)) return values;
  for (const line of readFileSync(filePath, 'utf8').split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
    if (!match) continue;
    let value = match[2];
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    values[match[1]] = value;
  }
  return values;
}

const root = process.cwd();
const fileValues = {
  ...readEnvFile(resolve(root, '.env')),
  ...readEnvFile(resolve(root, '.env.local')),
};

const missing = REQUIRED_VARS.filter(
  (name) => !(process.env[name] || fileValues[name])
);

if (missing.length > 0) {
  console.error(`[dev-guard] Variables d'environnement manquantes : ${missing.join(', ')}`);
  console.error('[dev-guard] Copiez .env.example vers .env.local puis renseignez les valeurs.');
  process.exit(1);
}

console.log('[dev-guard] Environnement local complet.');
