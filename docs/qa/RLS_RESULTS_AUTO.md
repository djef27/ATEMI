# Résultats RLS automatiques (lecture seule, sandbox)
Date : 2026-12-14T22:38:02.037Z
Rôles testés : anon, aucun
Rôles ignorés : clientA (identifiants absents); clientB (identifiants absents); vendorA (identifiants absents); vendorB (identifiants absents); admin (identifiants absents)

| Table | Sensible ? | service | anon | clientA | clientB | recouvr. A/B client | vendorA | vendorB | recouvr. A/B vendeur |
|---|---|---|---|---|---|---|---|---|---|
| ai_providers | non | 0 | 0 | - | - | n/a | - | - | n/a |
| attribute_values | non | 4 | 4 | - | - | n/a | - | - | n/a |
| brands | non | 2 | 2 | - | - | n/a | - | - | n/a |
| categories | non | 13 | 13 | - | - | n/a | - | - | n/a |
| category_attributes | non | 4 | 4 | - | - | n/a | - | - | n/a |
| content_concepts | non | 0 | 0 | - | - | n/a | - | - | n/a |
| content_projects | non | 0 | 0 | - | - | n/a | - | - | n/a |
| content_queue | non | 0 | 0 | - | - | n/a | - | - | n/a |
| deliveries | non | 0 | 0 | - | - | n/a | - | - | n/a |
| delivery_zones | non | 39 | 39 | - | - | n/a | - | - | n/a |
| drivers | non | 0 | 0 | - | - | n/a | - | - | n/a |
| generation_jobs | non | 0 | 0 | - | - | n/a | - | - | n/a |
| idempotency_keys | non | 0 | 0 | - | - | n/a | - | - | n/a |
| media_assets | non | 0 | 0 | - | - | n/a | - | - | n/a |
| notifications | oui | 0 | 0 | - | - | n/a | - | - | n/a |
| order_items | oui | 0 | 0 | - | - | n/a | - | - | n/a |
| order_status_history | oui | 0 | 0 | - | - | n/a | - | - | n/a |
| orders | oui | 0 | 0 | - | - | n/a | - | - | n/a |
| payments | oui | 0 | 0 | - | - | n/a | - | - | n/a |
| platform_accounts | oui | 0 | 0 | - | - | n/a | - | - | n/a |
| product_attribute_values | non | 4 | 4 | - | - | n/a | - | - | n/a |
| product_delivery_zones | non | 1 | 1 | - | - | n/a | - | - | n/a |
| product_images | non | 0 | 0 | - | - | n/a | - | - | n/a |
| product_reviews | non | 1 | 1 | - | - | n/a | - | - | n/a |
| product_variants | non | 3 | 3 | - | - | n/a | - | - | n/a |
| products | non | 3 | 3 | - | - | n/a | - | - | n/a |
| profiles | oui | 3 | 0 | - | - | n/a | - | - | n/a |
| publishing_history | non | 0 | 0 | - | - | n/a | - | - | n/a |
| scripts | non | 0 | 0 | - | - | n/a | - | - | n/a |
| system_settings | non | 0 | 0 | - | - | n/a | - | - | n/a |
| usage_records | non | 0 | 0 | - | - | n/a | - | - | n/a |
| vendors | oui | 1 | 0 | - | - | n/a | - | - | n/a |

## Points à examiner
- Aucun recouvrement détecté sur les tables jugées sensibles par leur nom.

## Fonctions RPC à revoir manuellement (non appelées par ce script)
- assert_delivery_status_caller
- assert_server_only_context
- check_idempotency_key
- claim_pending_whatsapp_notifications
- cleanup_expired_trash_products
- cleanup_idempotency_keys
- confirm_deposit_payment
- confirm_full_payment
- create_order
- create_order_with_country
- create_order_with_integer_xof_amounts
- get_admin_order_summary
- get_my_role
- get_my_vendor_id
- get_order_by_email
- get_order_receipt
- get_order_tracking
- is_admin
- is_customer_of_order
- is_driver
- is_product_visible
- is_vendor
- is_vendor_of_order
- order_has_vendor_items
- prepare_admin_order_notification
- prepare_order_notifications
- prepare_vendor_order_notification
- product_sales_counts
- release_expired_order_reservations
- restore_order_stock
- store_idempotency_response
- update_delivery_status

Limites : lecture seule ; un recouvrement n'est pas toujours une faille (données publiques normales) ; l'absence de recouvrement ne prouve pas que les écritures sont protégées.