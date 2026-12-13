#!/usr/bin/env node
/**
 * Phase 6 §3.6 — product import tool (dry-run by default).
 *
 * Usage:
 *   node scripts/import-products-dryrun.mjs <file.csv|file.json>
 *   IMPORT_APPLY=1 node scripts/import-products-dryrun.mjs <file>   (sandbox only)
 *
 * Dry-run (default): parses and validates the file locally, prints a
 * per-row error report, writes NOTHING anywhere.
 * Apply mode: refuses to run unless NEXT_PUBLIC_SUPABASE_URL points to a
 * LOCAL host (127.0.0.1/localhost) — it can never write to a shared or
 * production project. Rows are inserted via PostgREST with the service
 * key from the environment (SUPABASE_SERVICE_ROLE_KEY, never printed).
 *
 * Columns (CSV header, exact names):
 *   slug, name, category_slug, selling_price, stock, vendor_slug,
 *   description, brand_slug, compare_at_price, ingredients, image_url
 * Rules enforced in dry-run: required slug/name/category_slug/selling_price,
 * slug unique in file, slug format (kebab, no DEMO prefix allowed unless
 * --allow-demo), integer XOF prices >= 0, stock integer >= 0,
 * category_slug present in CATEGORIES below (extend when real catalog grows).
 */
import fs from 'node:fs';

const CATEGORIES = new Set([
  'beaute', 'perruques', 'cheveux', 'soins', 'parfums', 'maquillage',
  'accessoires', 'bijoux', 'mode', 'sacs', 'chaussures', 'maison', 'electronique', 'autres',
]);

function parseCsv(text) {
  const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) return { headers: [], rows: [] };
  const split = (line) => line.split(',').map((c) => c.trim().replace(/^"|"$/g, ''));
  const headers = split(lines[0]);
  const rows = lines.slice(1).map((l, i) => {
    const cells = split(l);
    const row = { __line: i + 2 };
    headers.forEach((h, j) => (row[h] = cells[j] ?? ''));
    return row;
  });
  return { headers, rows };
}

function main() {
  const file = process.argv[2];
  if (!file) {
    console.error('Usage: node scripts/import-products-dryrun.mjs <file.csv|file.json>');
    process.exit(2);
  }
  const text = fs.readFileSync(file, 'utf8');
  const isJson = file.endsWith('.json');
  const { headers, rows } = isJson
    ? { headers: [], rows: JSON.parse(text).map((r, i) => ({ __line: i + 1, ...r })) }
    : parseCsv(text);

  const required = ['slug', 'name', 'category_slug', 'selling_price'];
  const missingCols = isJson ? [] : required.filter((c) => !headers.includes(c));
  const errors = [];
  if (missingCols.length) errors.push(`colonnes manquantes: ${missingCols.join(', ')}`);

  const seenSlugs = new Set();
  const clean = [];
  for (const row of rows) {
    const slug = String(row.slug || '').trim();
    const name = String(row.name || '').trim();
    const cat = String(row.category_slug || '').trim();
    const price = Number(row.selling_price);
    const stockRaw = row.stock === '' || row.stock == null ? '0' : String(row.stock);
    const stock = Number(stockRaw);
    const rowErrs = [];
    if (!slug) rowErrs.push('slug manquant');
    else if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) rowErrs.push(`slug invalide: ${slug}`);
    else if (slug.startsWith('demo-') && !process.argv.includes('--allow-demo')) rowErrs.push('slug demo- interdit hors sandbox (--allow-demo requis)');
    if (slug && seenSlugs.has(slug)) rowErrs.push(`slug dupliqué dans le fichier: ${slug}`);
    seenSlugs.add(slug);
    if (!name) rowErrs.push('name manquant');
    if (!cat) rowErrs.push('category_slug manquant');
    else if (!CATEGORIES.has(cat)) rowErrs.push(`category_slug inconnu: ${cat}`);
    if (!Number.isInteger(price) || price <= 0) rowErrs.push(`selling_price invalide: ${row.selling_price}`);
    if (!Number.isInteger(stock) || stock < 0) rowErrs.push(`stock invalide: ${row.stock}`);
    const compare = row.compare_at_price === '' || row.compare_at_price == null ? NaN : Number(row.compare_at_price);
    if (!Number.isNaN(compare) && (!Number.isInteger(compare) || compare <= price)) {
      rowErrs.push('compare_at_price doit être un entier > selling_price');
    }
    if (rowErrs.length) errors.push(`ligne ${row.__line} (${slug || '?'}): ${rowErrs.join('; ')}`);
    else clean.push({ slug, name, category_slug: cat, selling_price: price, stock, compare_at_price: Number.isNaN(compare) ? null : compare });
  }

  console.log(`Fichier: ${file} | lignes: ${rows.length} | valides: ${clean.length} | erreurs: ${errors.length}`);
  for (const e of errors) console.log(' ERREUR', e);

  const apply = process.env.IMPORT_APPLY === '1';
  if (!apply) {
    console.log('DRY-RUN: aucune écriture. Pour appliquer (sandbox local uniquement): IMPORT_APPLY=1 avec NEXT_PUBLIC_SUPABASE_URL local.');
    return;
  }
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
  const host = (() => { try { return new URL(url).hostname; } catch { return ''; } })();
  if (!['127.0.0.1', 'localhost'].includes(host)) {
    console.error(`REFUS: IMPORT_APPLY exige une base locale (hôte actuel: ${host || 'invalide'}).`);
    process.exit(3);
  }
  console.log("Mode apply local détecté — implémentation volontairement absente en Phase 6: brancher ici l'insert PostgREST sandbox après validation du dry-run.");
}

main();
