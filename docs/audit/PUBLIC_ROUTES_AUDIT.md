# Audit des routes publiques / à session optionnelle — données exposées, protections, préalables

**Statut :** audit statique (lecture de code uniquement). Aucun SQL exécuté, aucune connexion à une base, aucun secret affiché.

**Routes couvertes :** `/api/orders`, `/api/order/recovery`, `/api/payment/initiate`, `/api/payment/saspay/verify`, `/api/cart/quote`, `/api/products/stock`, `/api/contact`, `/api/newsletter`.

**Note préalable sur la clé de rate-limit :** `getClientIp()` (src/lib/request.ts:14-21) ne renvoie un IP que si `process.env.VERCEL === '1'` et un `x-vercel-forwarded-for` valide ; sinon tout client partage la clé `'anonymous'`. Les limites ci-dessous sont donc par-IP uniquement sur Vercel ; hors Vercel, une seule grosse limite commune.

---

## Tableau récapitulatif

| Route | Rate limit (config, fenêtre, max, clé) | Validation | Vérif. origine / jeton | Données exposées au non-authentifié | Risque |
|---|---|---|---|---|---|
| `/api/orders` | `orderCreate` : 10 / 60 s, clé `ip` (src/lib/rate-limit.ts:206-210 ; src/app/api/orders/route.ts:61-64) | zod `createOrderSchema` (champs `checkoutCustomerFieldsSchema` : src/lib/validations.ts:56-93 ; schéma étendu dans la route : src/app/api/orders/route.ts:41-55) | Idempotency-Key (fallback déterministe) | `tracking_token`, `order_id`, `order_number`, `subtotal`, `delivery_fee`, `total_amount`, `deposit_amount`, `delivery_balance` | moyen |
| `/api/order/recovery` | `orderRecovery` : 5 / 15 min, clé `ip` (src/lib/rate-limit.ts:221-225 ; src/app/api/order/recovery/route.ts:27-30) | zod `orderRecoverySchema` (src/lib/validations.ts:466-477) | Aucune | `tracking_token`, `order_number`, `status`, `total_amount`, `deposit_amount`, `delivery_balance`, `delivery_city`, `created_at` | moyen (limitée par quota strict) |
| `/api/payment/initiate` | `paymentInitiate` : 10 / 60 s, clé `ip` (src/lib/rate-limit.ts:194-198 ; src/app/api/payment/initiate/route.ts:70-73) | zod `paymentInitiateSchema` (src/lib/validations.ts:449-454) + vérif pays/moyen | Idempotency-Key (fallback déterministe) + `order_number`+`tracking_token` | `payment_url` (FedaPay/SasPay), `transaction_id` + `customer{name,phone,email}` (kkiapay) | moyen/élevé |
| `/api/payment/saspay/verify` | `paymentInitiate` : 10 / 60 s, clé `ip` (src/app/api/payment/saspay/verify/route.ts:10-13) | validation manuelle (order_number, tracking_token UUID) | `order_number`+`tracking_token` | `provider`, `status` uniquement | faible |
| `/api/cart/quote` | `general` : 60 / 60 s, clé `cart-quote:<ip>` (src/lib/rate-limit.ts:233-237 ; src/app/api/cart/quote/route.ts:81-84) | zod `cartQuoteSchema` strict (src/app/api/cart/quote/route.ts:19-30) | Aucune | noms, ids, prix, quantités, stock (données catalogue publiques) | faible |
| `/api/products/stock` | `general` : 60 / 60 s, clé `stock:<ip>` (src/lib/rate-limit.ts:233-237 ; src/app/api/products/stock/route.ts:16-24) | zod `stockCheckSchema` (src/app/api/products/stock/route.ts:7-12) | Aucune | `product_id`, `name`, `requested`, `available` | faible |
| `/api/contact` | `general` : 60 / 60 s, clé `contact:<ip>` (src/lib/rate-limit.ts:233-237 ; src/app/api/contact/route.ts:15-16) | zod `contactSchema` (src/app/api/contact/route.ts:6-11) | Aucune | Aucun (réponse `{success:true}`) | faible |
| `/api/newsletter` | `general` : 60 / 60 s, clé `newsletter:<ip>` (src/lib/rate-limit.ts:233-237 ; src/app/api/newsletter/route.ts:12-13) | zod `newsletterSchema` (src/app/api/newsletter/route.ts:6-8) | Aucune | Aucun (réponse `{success:true}`) | faible |

---

## 1. `/api/orders`

**Protéctions**
- Rate limit : `checkRateLimit(ip, RATE_LIMIT_CONFIGS.orderCreate)` — config `orderCreate` : `windowMs: 60_000`, `max: 10`, `keyPrefix: 'rl:order:create:'` (src/lib/rate-limit.ts:206-210 ; appel src/app/api/orders/route.ts:61-64). `orderCreate` est couvert par `FINANCIAL_RATE_LIMIT_PREFIXES` (`rl:order:`) → en production, Redis est obligatoire (fail-closed, 503 si absent ; src/lib/rate-limit.ts:104-118).
- Validation zod : `orderItemSchema` = `{product_id: guid, quantity: int min 1 max 100}` ; `createOrderSchema` = `checkoutCustomerFieldsSchema` + `{delivery_zone_id: guid nullable optional, delivery_required: bool default true, country: 2 lettres majuscules (défaut 'BJ'), items: array (min 1, max 20)}`. Champs de `checkoutCustomerFieldsSchema` : `customer_name` (1-100), `customer_phone` (numéro, 7-15 chiffres), `customer_whatsapp` (nullable/optional), `customer_email` (email, nullable/''), `delivery_address` (nullable/optional), `delivery_city` (nullable/optional), `customer_notes` (nullable/optional) (src/lib/validations.ts:56-93 ; src/app/api/orders/route.ts:41-55).
- Vérifications supplémentaires : pays géographique supporté + pays de paiement supporté (src/app/api/orders/route.ts:95-106) ; numéro de téléphone conforme au pays (L111-161) ; adresse et ville de livraison requises si `delivery_required` (L164-176) ; zone de livraison existante et disponible pour la ville/pays (L178-226).
- Session optionnelle (guest checkout) : `auth.getUser()` sans refus si absent (src/app/api/orders/route.ts:229-231).
- Idempotency : clé `Idempotency-Key` ou fallback déterministe (méthode+URL+body-hash) ; doublon renvoyé en 409 (L233-277).
- Aucune vérification d'origine.

**Données exposées** (succès, HTTP 200) : `{ success: true, data: rpcData }` où `rpcData` contient (typage du code, src/app/api/orders/route.ts:343-353) : `order_id`, `order_number`, `tracking_token`, `subtotal`, `delivery_fee`, `total_amount`, `deposit_amount`, `delivery_balance`. En plus, un e-mail de confirmation (fire-and-forget) est envoyé si `customer_email` est fourni, incluant le `trackingToken` (L343-378).

**Préalable pour un appel réussi** : corps conforme (champs ci-dessus, pays supporté, zone de livraison résolue si livraison requise), puis création via le RPC `create_order_with_integer_xof_amounts` (src/app/api/orders/route.ts:280-295) ; l'ordre doit être créé dans un état créable (le RPC lève sinon une erreur).

**Risque : moyen** (crée des commandes, accepte PII : nom, téléphone, e-mail éventuel, adresse ; limitée à 10 req/60 s/IP mais sans authentification).

---

## 2. `/api/order/recovery`

**Protéctions**
- Rate limit : `checkRateLimit(\`ip:${ip}\`, RATE_LIMIT_CONFIGS.orderRecovery)` — config : fenêtre 15 min (`windowMs: 900_000`), `max: 5`, `keyPrefix: 'rl:order:recovery:'` (src/lib/rate-limit.ts:221-225 ; src/app/api/order/recovery/route.ts:27-30). Couvert par `FINANCIAL_RATE_LIMIT_PREFIXES` → fail-closed en production sans Redis.
- Validation zod : `orderRecoverySchema` = `{order_number: string (1-40), email: string (email valide)}` (src/lib/validations.ts:466-477).
- Aucune vérification d'origine ; aucune session.

**Anti-énumération** : la réponse 404 est générique et identique quel que soit l'existence de la commande — `{ success: false, error: 'Commande non trouvée pour ce numéro et cet e-mail' }` (src/app/api/order/recovery/route.ts:69-73). La recherche se fait sur `order_number` **et** `customer_email` (jointure, src/app/api/order/recovery/route.ts:57-59). Aucun mécanisme de délai différé (sleep/anti-timing) n'est codé dans la route (non déterminé).

**Données exposées** (cas trouvé, HTTP 200) : `{ found: true, order_number, tracking_token, status, total_amount, deposit_amount, delivery_balance, currency: 'XOF', delivery_city, created_at }` (src/app/api/order/recovery/route.ts:76-87). La sélection exclut délibérément `customer_name` et `customer_phone` (commentaire L50-51 : « Minimal disclosure »).

**Préalable pour un appel réussi** : corps `{order_number, email}` valides et une commande existante avec ce numéro ET cet e-mail.

**Risque : moyen** (le `tracking_token` et les montants sont renvoyés à toute personne connaissant/guettant numéro+e-mail ; quota strict 5/15 min/IP atténue l'énumération).

---

## 3. `/api/payment/initiate`

**Protéctions**
- Rate limit : `checkRateLimit(\`ip:${ip}\`, RATE_LIMIT_CONFIGS.paymentInitiate)` — config : 10 / 60 s, clé `ip` (src/lib/rate-limit.ts:194-198 ; src/app/api/payment/initiate/route.ts:70-73). `paymentInitiate` est couvert by `rl:pay:` → fail-closed en production sans Redis.
- Validation zod : `paymentInitiateSchema` = `{order_number: string (1-50), tracking_token: guid, country: string (2, optionnel), payment_method: string (≤50, optionnel)}` (src/lib/validations.ts:449-454).
- Vérifications de cohérence : `country` (si fourni) doit être supporté par `getPaymentMethods(country)` ; `payment_method` (si fourni) doit être dans les méthodes du pays (src/app/api/payment/initiate/route.ts:88-103).
- Idempotency : clé `Idempotency-Key` ou fallback déterministe (`pay:initiate`) (src/app/api/payment/initiate/route.ts:106-151).
- Vérification de l'ordre : `order_number` + `tracking_token` doivent correspondre à une commande (recherche par jointure sur `orders`, src/app/api/payment/initiate/route.ts:158-171 ; le `tracking_token` est requis pour retrouver la commande).
- Vérification du paiement : une ligne `payments` doit exister pour la commande (`payment_type = 'full_payment'`, sinon fallback legacy `deposit`), avec statut `pending` ou `failed` ; la commande doit avoir statut `pending_payment` ; le provider du paiement doit correspondre à `getPaymentConfig().provider` ou ne rien avoir de transaction (src/app/api/payment/initiate/route.ts:173-225).
- Contraintes par provider : saspay → pays `BJ` uniquement et `NEXT_PUBLIC_APP_URL` configurée (https en production) ; kkiapay → clés apiKey/privateKey/secretKey configurées ; fedapay → `config.apiSecret` configuré ; mock → `config.isMock`. Pour fedapay, le téléphone du client doit être valide pour le pays (`normalizeFedaPayPhone`) (src/app/api/payment/initiate/route.ts:227-273, 454-460, 603-608, 643-651).
- Aucune vérification d'origine.

**Données exposées** selon le provider de sortie :
- saspay : `{success: true, provider: 'saspay', payment_url}` (ou `{success: true, provider: 'saspay', pending_confirmation: true}` avec HTTP 202) (src/app/api/payment/initiate/route.ts:318-324, 327-329, 429-443).
- kkiapay : `{success: true, provider: 'kkiapay', amount, public_key, sandbox, transaction_id, country, customer: {name, phone, email}}` — expose les données client de la commande (src/app/api/payment/initiate/route.ts:479-494).
- mock : `{success: true, provider: 'mock', amount}` (L514).
- fedapay : `{success: true, payment_url}` (L734-739).

**Préalable pour un appel réussi** : `{order_number, tracking_token}` valides, commande existante avec statut `pending_payment`, paiement `full_payment` (ou legacy `deposit`) avec statut `pending`/`failed`, pays/moyen cohérents avec le provider configuré.

**Risque : moyen/élevé** (démarre une vraie transaction chez le provider ; pour kkiapay expose nom/téléphone/e-mail du client ; limitée à 10 req/60 s/IP).

---

## 4. `/api/payment/saspay/verify`

**Protéctions**
- Rate limit : `checkRateLimit(getClientIp(request), RATE_LIMIT_CONFIGS.paymentInitiate)` (10/60 s, clé `ip`) (src/app/api/payment/saspay/verify/route.ts:10-13).
- Validation manuelle (pas de zod) : `order_number` string de 3 à 100 caractères, `tracking_token` correspondant à l'expression régulière UUID (src/app/api/payment/saspay/verify/route.ts:21-33).
- Vérification via `order_number` + `tracking_token` (recherche commande par jointure, puis paiement `full_payment` ou legacy `deposit`).

**Données exposées** : si la commande/paiement est introuvable → 404 générique `{success: false, error: 'Commande introuvable'}` ou `'Paiement introuvable'` (pas de différence d'énumération, src/app/api/payment/saspay/verify/route.ts:42-47, 65-69). Sinon : `{success: true, provider: 'other', status: 'pending'}` si le provider du paiement n'est pas saspay (L71-73), ou `{success: true, provider: 'saspay', status: <statut>}` avec HTTP 202 si `pending`, 200 sinon (L75-79).

**Préalable pour un appel réussi** : corps `{order_number, tracking_token}` valides et commande+paiement trouvés ; le statut renvoyé vient de `reconcileSasPayCheckout`.

**Risque : faible** (ne renvoie que le provider et un statut ; aucun token ni identifiant).

---

## 5. `/api/cart/quote`

**Protéctions**
- Rate limit : `checkRateLimit(\`cart-quote:${getClientIp(request)}\`, RATE_LIMIT_CONFIGS.general)` (60/60 s, clé `cart-quote:<ip>`) (src/app/api/cart/quote/route.ts:81-84).
- Validation zod (`cartQuoteSchema`, `.strict()`) : `items`: tableau de 1 à 50 objets stricts `{product_id: guid, quantity: int min 1 max 999}` ; `delivery_required: bool (défaut true)` ; `delivery_zone_id: guid nullable optionnel` ; `country: string de 2 caractères (optionnel)` ; `city: string ≤100 nullable optionnel`. Les champs de prix (`price`, `prix`, `selling_price`, `amount`, `montant`, `subtotal`, `total`, `line_total`, `delivery_fee`, `deposit_amount`, `remaining_amount`) sont explicitement rejetés (« Prix client refusé… », src/app/api/cart/quote/route.ts:57-79).
- Aucune vérification d'origine.

**Données exposées** (succès) : `items` (`product_id`, `name`, `unit_price`, `quantity`, `line_total`, `available_stock`), `subtotal`, `delivery` (`required`, `zone_id`, `zone_name`, `city`, `country`, `fee`), `delivery_fee`, `total`, `currency: 'XOF'`, `payment_model: 'full_payment'`, `deposit_rate: 100`, `deposit_amount: total`, `remaining_amount: 0`, `stock_changed`, `stock_issues`, `warnings`, `quoted_at` (src/app/api/cart/quote/route.ts:266-287). Prix et zones sont relus en base (products, delivery_zones) ; si un produit est introuvable/inactif, il apparaît dans `stock_issues`/`warnings`.

**Préalable pour un appel réussi** : tableau `items` valide (GUIDs, quantités) ; si `delivery_required`, soit un `delivery_zone_id` valide, soit une `city` correspondant à une zone active/disponible.

**Risque : faible** (données catalogue publiques ; pas de PII).

---

## 6. `/api/products/stock`

**Protéctions**
- Rate limit : `checkRateLimit(\`stock:${ip}\`, RATE_LIMIT_CONFIGS.general)` (60/60 s) (src/app/api/products/stock/route.ts:16-24).
- Validation zod : `stockCheckSchema` = `items`: tableau de 1 à 100 objets `{product_id: guid, quantity: int min 1 max 100}` (src/app/api/products/stock/route.ts:7-12).
- Aucune vérification d'origine. Utilise le client session (anon) : lit `products` avec `id`, `name`, `stock`, `status = 'active'`, `deleted_at IS NULL`.

**Données exposées** : `{ success: true, issues: [{product_id, name, requested, available}] }` (src/app/api/products/stock/route.ts:69). Produits inconnus → `name: 'Produit inconnu'`, `available: 0`.

**Préalable pour un appel réussi** : tableau `items` valide ; chaque produit est simplement signalé (inconnu, ou rupture si `available < requested`).

**Risque : faible**.

---

## 7. `/api/contact`

**Protéctions**
- Rate limit : `checkRateLimit(\`contact:${ip}\`, RATE_LIMIT_CONFIGS.general)` (60/60 s) (src/app/api/contact/route.ts:15-16).
- Validation zod : `contactSchema` = `{name: string (1-200), email: string (email, ≤200), subject: string (1-300), message: string (10-5000)}` (src/app/api/contact/route.ts:6-11).
- Aucune vérification d'origine.

**Données exposées** : réponses `{success: true}` ou erreurs ; la soumission insère `{name, email, subject, message}` dans `contact_messages` via le client admin (src/app/api/contact/route.ts:41-48).

**Préalable pour un appel réussi** : corps conforme.

**Risque : faible**.

---

## 8. `/api/newsletter`

**Protéctions**
- Rate limit : `checkRateLimit(\`newsletter:${ip}\`, RATE_LIMIT_CONFIGS.general)` (60/60 s) (src/app/api/newsletter/route.ts:12-13).
- Validation zod : `newsletterSchema` = `{email: string (email, ≤200)}` (src/app/api/newsletter/route.ts:6-8).
- Aucune vérification d'origine.

**Données exposées** : réponses `{success: true}` ou erreurs ; l'e-mail est upserté dans `newsletter_subscribers` (ignoreDuplicates) (src/app/api/newsletter/route.ts:40-45).

**Préalable pour un appel réussi** : corps `{email}` valide.

**Risque : faible**.

---

## 9. tracking_token / identifiant de paiement renvoyé à un utilisateur non authentifié

| Route | `tracking_token` exposé ? | Identifiant de paiement (order id / payment id) exposé ? | Preuve |
|---|---|---|---|
| `/api/orders` | **Oui** — `data` = `rpcData` inclut `tracking_token` (typage src/app/api/orders/route.ts:343-353, réponse L382-385). Aussi dans l'e-mail de confirmation (fire-and-forget) si `customer_email` fourni (L343-378). | **Oui** — `order_id` dans `rpcData` (même typage) | src/app/api/orders/route.ts:343-353, 382-385, 367-378 |
| `/api/order/recovery` | **Oui** — `tracking_token` dans la réponse (src/app/api/order/recovery/route.ts:79) | **Non** (ni order_id ni payment id sélectionnés, L54-56) | src/app/api/order/recovery/route.ts:54-56, 76-87 |
| `/api/payment/initiate` | **Non** (le `tracking_token` est une entrée, jamais renvoyé) | **Non** dans les réponses (kkiapay renvoie `transaction_id` = provider transaction id, pas l'id DB) | src/app/api/payment/initiate/route.ts:158-197, 479-494, 734-739 |
| `/api/payment/saspay/verify` | **Non** | **Non** | src/app/api/payment/saspay/verify/route.ts:36-70, 75-79 |
| `/api/cart/quote` | **Non** | **Non** | src/app/api/cart/quote/route.ts:88-93, 269-287 |
| `/api/products/stock` | **Non** | **Non** | src/app/api/products/stock/route.ts:39-47, 69 |
| `/api/contact` | **Non** | **Non** | src/app/api/contact/route.ts:41-48, 58 |
| `/api/newsletter` | **Non** | **Non** | src/app/api/newsletter/route.ts:40-45, 55 |

**Conclusion partielle :** `/api/orders` et `/api/order/recovery` renvoient le `tracking_token` à un appelant non authentifié (guest). `/api/payment/initiate` (kkiapay) expose les données client de la commande (nom, téléphone, e-mail) à un appelant non authentifié.
