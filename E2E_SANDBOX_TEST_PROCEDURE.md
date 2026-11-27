# Procédure E2E FedaPay Sandbox

Cette procédure valide le parcours FedaPay avant toute activation live. Elle ne
supprime aucune commande ni transaction historique et ne doit jamais utiliser de
clés live.

## Préparation

1. Utiliser un compte FedaPay Sandbox et les clés de test de ce compte.
2. Configurer côté serveur :
   - `PAYMENT_PROVIDER=fedapay`
   - `PAYMENT_API_SECRET` avec la clé secrète Sandbox
   - `PAYMENT_WEBHOOK_SECRET` avec le secret du webhook Sandbox
   - `PAYMENT_FEDAPAY_LIVE_ENABLED=false`
   - `NEXT_PUBLIC_APP_URL` avec l’URL HTTPS publique de test
   - `SUPABASE_SERVICE_ROLE_KEY` et les variables Upstash requises par les routes financières
3. Configurer dans le tableau de bord Sandbox un webhook POST vers
   `https://<domaine-test>/api/payment/webhook`, en activant les événements de
   transaction `created`, `approved`, `declined` et `canceled`.
4. Appliquer la migration additive
   `20261120100000_expose_payment_status_to_order_receipt.sql` avant de publier
   l’interface de retour. Elle expose uniquement le statut de l’acompte au RPC
   de reçu ; aucune commande ni transaction n’est modifiée ou supprimée.
5. Vérifier que les migrations existantes couvrent la création atomique des
   commandes, la traçabilité des transactions, les clés d’idempotence et
   l’index unique `(provider, provider_transaction_id)`.
6. Vérifier dans le compte marchand que le pays et les moyens voulus sont
   activés. La documentation FedaPay liste le Bénin (MTN, Moov, Celtiis, BMO,
   Coris Money), le Togo (Mixx By Yas, Moov) et la Côte d’Ivoire (MTN), ainsi
   que Visa/Mastercard dans toutes les régions. La disponibilité réelle dépend
   de l’activation du compte et des moyens affichés par la page FedaPay.

Le checkout ATEMI ne propose actuellement FedaPay que pour le Bénin, le Togo et
la Côte d’Ivoire, en XOF. La documentation FedaPay liste aussi le Niger (Airtel)
et le Sénégal (Free), mais ces pays restent désactivés dans ATEMI tant que leur
prise en charge par le compte marchand et le parcours de téléphone n’ont pas été
confirmés. Les pays non pris en charge ne doivent pas être testés en contournant
l’API publique.

## Scénarios

Le parcours ATEMI utilise une page de paiement FedaPay hébergée et ne force pas
de `mode` de paiement lors de la création : les options sont affichées par
FedaPay selon le pays et le compte Sandbox. Utiliser uniquement les données de
test indiquées dans le compte et la documentation Sandbox. Le numéro `64000001`
documenté dans l’exemple FedaPay concerne le flux sans redirection ; ne pas
supposer qu’il s’applique à la page hébergée.

| Scénario | Vérification attendue |
|---|---|
| Paiement réussi | Le webhook signé est confirmé par `GET /v1/transactions/{id}` ; montant XOF et commande correspondent avant que le RPC atomique confirme paiement/commande. Le reçu et les notifications sont émis une seule fois. |
| Paiement refusé ou annulé | Le paiement est enregistré comme échoué ; la commande n’est pas confirmée et reste réessayable. |
| Paiement en attente | Aucun statut `paid`/`confirmed` n’est écrit ; l’interface indique que la confirmation est en attente. |
| Double clic / rechargement | La même clé d’idempotence et la transaction déjà créée évitent une nouvelle tentative fournisseur. |
| Webhook identique rejoué | Réponse idempotente ; pas de second RPC gagnant, reçu ou notification supplémentaire. |
| Retour navigateur avant webhook | Le retour seul ne confirme jamais le paiement ; la page reste en attente jusqu’à confirmation serveur. |
| Montant ou devise altérés | Le webhook ne confirme pas le paiement si les données ne correspondent pas à la transaction relue chez FedaPay et au paiement en base. |
| Erreur réseau FedaPay | L’API renvoie une erreur réessayable ; la commande et son paiement en attente sont conservés. |
| Commande déjà payée | L’initialisation ne crée pas de nouvelle transaction. |
| Appareil mobile | Le checkout et la page hébergée FedaPay sont utilisables sur petit écran ; le retour garde les références de commande. |

Après chaque essai, contrôler sans modifier les données :

```sql
SELECT id, order_id, amount, currency, status, provider,
       transaction_reference, provider_transaction_id,
       payment_method, payment_url, verified_at, webhook_received_at
FROM public.payments
ORDER BY created_at DESC
LIMIT 10;
```

Le reçu est disponible uniquement après le statut serveur de confirmation.
Ne pas appeler l’API admin de confirmation pour simuler un paiement, ne pas
modifier manuellement les montants/statuts et ne pas supprimer les commandes
Sandbox.

## Passage en production (après approbation uniquement)

Le présent changement ne modifie aucune variable Vercel et ne déploie rien.
Après approbation explicite du compte marchand, une personne autorisée devra
configurer séparément les clés Live, le secret du webhook Live et
`PAYMENT_FEDAPAY_LIVE_ENABLED=true` dans l’environnement Vercel approprié,
puis mettre à jour l’URL webhook du tableau de bord. Ne pas activer ce drapeau
ni utiliser une clé Live avant cette approbation et la réussite des tests
Sandbox.
