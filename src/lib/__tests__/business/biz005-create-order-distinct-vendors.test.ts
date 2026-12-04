import fs from 'fs';
import path from 'path';

/**
 * BIZ-005 — garde statique sur la migration de correction préparée localement.
 *
 * La fonction `create_order` d'origine (migration 20260930000000, lignes
 * 375-387) incrémentait `v_vendor_count` à chaque LIGNE produit : un panier de
 * deux articles d'un même vendeur portait le compteur à 2, mettait
 * `orders.vendor_id` à NULL, et le dashboard vendeur n'affichait ni la
 * commande ni son chiffre d'affaires.
 *
 * Ce test vérifie la présence d'un compteur de vendeurs DISTINCTS dans le
 * fichier SQL préparé. Il ne prouve PAS que la migration a été appliquée ni
 * qu'elle fonctionne en base : l'exécution restera NON VÉRIFIÉE sans base de
 * test autorisée.
 */
const MIGRATION_PATH =
  'supabase/migrations/20261201090000_biz005_create_order_distinct_vendors.sql';
const absolutePath = path.join(process.cwd(), MIGRATION_PATH);
const readSql = () => fs.readFileSync(absolutePath, 'utf8');

describe('BIZ-005 — create_order compte les vendeurs distincts (migration NON APPLIQUÉE)', () => {
  it('le fichier SQL préparé existe et porte l’avertissement de non-application', () => {
    expect(fs.existsSync(absolutePath)).toBe(true);
    expect(readSql().trimStart()).toMatch(
      /^--\s*MIGRATION NON APPLIQUÉE — application nécessitant autorisation explicite du propriétaire/
    );
  });

  it('remplace public.create_order en conservant ses privilèges serveur uniquement', () => {
    const sql = readSql();
    expect(sql).toMatch(/CREATE OR REPLACE FUNCTION public\.create_order\(/i);
    // Même signature (12 paramètres, mêmes valeurs par défaut) que la
    // définition d'origine 20260930000000.
    expect(sql).toMatch(/p_customer_id\s+uuid\s+DEFAULT NULL::uuid/i);
    expect(sql).toMatch(/p_items\s+jsonb\s+DEFAULT '\[\]'::jsonb/i);
    expect(sql).toMatch(/p_provider\s+text\s+DEFAULT NULL::text/i);
    expect(sql).toMatch(/RETURNS jsonb/i);
    expect(sql).toMatch(
      /REVOKE ALL ON FUNCTION public\.create_order\([\s\S]*?\) FROM PUBLIC, anon, authenticated;/i
    );
    expect(sql).toMatch(
      /GRANT EXECUTE ON FUNCTION public\.create_order\([\s\S]*?\) TO service_role;/i
    );
    expect(sql).toMatch(/has_function_privilege\(\s*'anon'[\s\S]*?'public\.create_order/);
    expect(sql).toMatch(/has_function_privilege\(\s*'authenticated'[\s\S]*?'public\.create_order/);
    expect(sql).toMatch(/SECURITY DEFINER/i);
  });

  it('distingue les vendeurs avec un tableau au lieu d’incrémenter par ligne', () => {
    const sql = readSql();
    // Déclaration du tableau des vendeurs rencontrés.
    expect(sql).toMatch(/v_vendor_ids\s+uuid\[\]/i);
    // Ajout conditionnel : un vendeur déjà vu n'augmente pas le compteur.
    expect(sql).toMatch(
      /if not \(v_lines\.vendor_id = any\(v_vendor_ids\)\) then/i
    );
    expect(sql).toMatch(/array_append\(v_vendor_ids,\s*v_lines\.vendor_id\)/i);
  });

  it('chaque incrément du compteur est protégé par le garde de vendeur distinct', () => {
    const lines = readSql().split('\n');
    const incrementIndexes = lines
      .map((line, index) =>
        line.includes('v_vendor_count := v_vendor_count + 1') ? index : -1
      )
      .filter((index) => index >= 0);

    // Un seul endroit incrémente le compteur…
    expect(incrementIndexes).toHaveLength(1);
    // …et il est couvert par le garde `if not (... any(v_vendor_ids)) then`
    // juste au-dessus. L'ancien incrément inconditionnel (exécuté pour chaque
    // ligne produit, hors de tout garde) n'existe plus.
    const guardWindow = lines
      .slice(Math.max(0, incrementIndexes[0] - 4), incrementIndexes[0] + 1)
      .join('\n');
    expect(guardWindow).toMatch(
      /if not \(v_lines\.vendor_id = any\(v_vendor_ids\)\) then/
    );
  });

  it('conserve les règles métier : panier vide rejeté, NULL seulement en multi-vendeur', () => {
    const sql = readSql();
    expect(sql).toMatch(
      /if v_vendor_count = 0 then\s*raise exception 'Aucun produit valide dans le panier'/i
    );
    expect(sql).toMatch(
      /if v_vendor_count > 1 then\s*v_vendor_id := null;/i
    );
    // Deux articles du même vendeur : compteur à 1, vendor_id conservé.
    expect(sql).toMatch(/v_vendor_id := v_lines\.vendor_id;/);
  });
});
