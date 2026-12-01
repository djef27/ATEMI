/**
 * ARCH-004 — résolution TypeScript du paquet `server-only`.
 *
 * Next.js fournit `server-only` via son alias interne
 * (`next/dist/compiled/server-only`) et fait échouer le build si un Client
 * Component l'importe ; le paquet npm n'est pas installé dans ce dépôt. Cette
 * déclaration ambient couvre donc uniquement la résolution TypeScript — elle
 * n'ajoute aucun comportement runtime.
 */
declare module 'server-only';
