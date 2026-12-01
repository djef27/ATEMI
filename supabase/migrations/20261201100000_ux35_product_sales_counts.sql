-- MIGRATION NON APPLIQUÉE — application nécessitant autorisation explicite du propriétaire.
-- UX-35 — agrégat « meilleures ventes » exécuté côté base.
--
-- Avant : la page catalogue chargeait tous les produits actifs, puis toutes
-- les lignes `order_items` correspondantes, pour compter et trier en mémoire
-- (pagination mémoire, réponse potentiellement très lourde, lecture soumise
-- aux droits RLS du visiteur — un visiteur anonyme n'a probablement aucun
-- droit de lecture sur `order_items`, ce qui rendait le classement muet).
--
-- Après : cette fonction agrège `SUM(quantity)` par produit dans la base et
-- renvoie uniquement les identifiants concernés avec leur total. Elle est
-- SECURITY DEFINER (l'agrégat est calculé au-delà des policies de lecture)
-- avec un `search_path` figé, un plafond de 1000 identifiants par appel, et
-- des privilèges limités : PUBLIC révoqué, exécution accordée à anon,
-- authenticated et service_role uniquement.
--
-- Effet de bord assumé : les totaux de vente par produit deviennent lisibles
-- par les rôles applicatifs (c'est l'objectif du classement public). À
-- valider par le propriétaire avant application.
--
-- Côté application, `src/lib/catalog/sales-ranking.ts` appelle cette RPC et
-- retombe sur le comptage ligne à ligne tant que cette migration n'est pas
-- appliquée. Aucune migration n'a été appliquée, aucune opération financière
-- ni requête distante n'a été effectuée : la vérification runtime reste
-- NON VÉRIFIÉE sans base de test autorisée.

create or replace function public.product_sales_counts(p_product_ids uuid[])
returns table (product_id uuid, sales_count bigint)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if p_product_ids is not null
     and coalesce(array_length(p_product_ids, 1), 0) > 1000 then
    raise exception 'Trop de produits demandés pour le classement des ventes';
  end if;

  return query
    select oi.product_id,
           coalesce(sum(oi.quantity), 0)::bigint as total_sold
      from public.order_items oi
     where p_product_ids is null
        or oi.product_id = any (p_product_ids)
     group by oi.product_id;
end;
$$;

revoke all on function public.product_sales_counts(uuid[]) from public;
grant execute on function public.product_sales_counts(uuid[]) to anon, authenticated, service_role;
