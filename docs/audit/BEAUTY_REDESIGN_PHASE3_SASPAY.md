# Phase 3 §3.6 — SasPay mocks : confirmation (2026-12-13)

Rejeu ciblé sur la branche `redesign/beauty-store` @ `66d7be8` :

```
npx jest --runInBand --silent \
  src/lib/__tests__/payment/saspay-reconciliation.test.ts \
  src/lib/__tests__/payment/saspay.test.ts \
  src/app/api/payment/saspay/webhook/__tests__/route.test.ts \
  src/app/api/payment/initiate/__tests__/saspay-route.test.ts \
  src/lib/__tests__/payment/idempotency.test.ts
→ PASS : 5 suites / 34 tests (62,6 s)
```

Couverture par scénario exigé (ligne 10 du tableau claims-vs-evidence) :

| Scénario | Test | Résultat |
|---|---|---|
| Succès | réconciliation `confirms a verified full payment through the RPC exactly once` ; webhook `reconciles a valid signed success event exactly once` | PASS |
| Échec (transaction vérifiée échouée / checkout rejeté) | `persists a failed verified transaction as failed payment + session` | PASS |
| Annulation | `maps a cancelled checkout to failed and persists the session status` | PASS |
| Expiration | `maps an expired checkout to failed` | PASS |
| Montant divergent | `rejects a divergent verified amount without calling the confirmation RPC` (+ transaction id mismatch) | PASS |
| Rejeu webhook | `returns the stored response on webhook replay without reconciling again` ; `treats a replayed success on an already-paid payment as already processed` | PASS |
| Signature invalide | `rejects an invalid signature with 401 before any reconciliation` | PASS |
| Idempotence | suite `idempotency.test.ts` + initiation SasPay (session durable, montant issu de la session persistée) | PASS |
| Événement inconnu | `acknowledges unknown event types without reconciliation` | PASS |

**Limite inchangée :** l'E2E sandbox réel reste bloqué (compte marchand SasPay, clés sandbox, webhooks enregistrés, Supabase sandbox isolé). Aucun paiement réel n'a été effectué ; ces tests sont des mocks, comme explicitement requis.
