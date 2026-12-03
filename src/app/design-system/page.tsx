import { notFound } from 'next/navigation';
import Breadcrumbs from '@/components/breadcrumbs';
import InteractiveShowcase from '@/components/design-system/interactive-showcase';
import {
  AccordionItem,
  Badge,
  Banner,
  Button,
  CheckboxField,
  Container,
  EmptyState,
  ErrorState,
  Rating,
  Section,
  SelectField,
  Skeleton,
  TextField,
  TrustBar,
} from '@/components/design-system/primitives';

export const metadata = {
  title: 'Design system — aperçu local',
  robots: { index: false, follow: false },
};

export default function DesignSystemPage() {
  if (process.env.NODE_ENV !== 'development') notFound();

  return (
    <main className="min-h-screen bg-atemi-ivory font-atemiBody text-atemi-charcoal">
      <Container className="py-8 sm:py-12">
        <Breadcrumbs items={[{ label: 'Design system' }]} />
        <header className="mb-10 max-w-3xl">
          <Badge variant="neutral">Aperçu interne · développement uniquement</Badge>
          <h1 className="mt-4 font-atemiDisplay text-3xl font-bold text-atemi-charcoal sm:text-4xl">
            Système de design ATEMI
          </h1>
          <p className="mt-3 leading-7 text-atemi-muted">
            Éléments de présentation seulement. Aucun produit, prix, avis ou engagement de démonstration n’est présenté comme donnée réelle.
          </p>
        </header>

        <Section title="Palette de marque" description="La terracotta claire est réservée aux surfaces et accents; utiliser sa nuance sombre pour le texte.">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              { label: 'Ivoire', color: 'bg-atemi-ivory' },
              { label: 'Terracotta', color: 'bg-atemi-terracotta' },
              { label: 'Sable', color: 'bg-atemi-sand' },
              { label: 'Charbon', color: 'bg-atemi-charcoal' },
              { label: 'Texte secondaire', color: 'bg-atemi-muted' },
              { label: 'Terracotta texte', color: 'bg-atemi-terracotta-text' },
            ].map(({ label, color }) => (
              <div key={color} className="overflow-hidden rounded-atemi-md border border-atemi-sand bg-white">
                <div className={`h-16 ${color}`} />
                <p className="p-3 text-sm font-medium">{label}</p>
              </div>
            ))}
          </div>
        </Section>

        <Section title="Actions et états">
          <div className="flex flex-wrap items-center gap-3">
            <Button>Action principale</Button>
            <Button variant="secondary">Action secondaire</Button>
            <Button variant="quiet">Action discrète</Button>
            <Button variant="danger">Action destructive</Button>
            <Button disabled>Indisponible</Button>
          </div>
          <div className="mt-5 flex flex-wrap gap-2">
            <Badge variant="neutral">Information</Badge>
            <Badge variant="sale">Exemple : promotion</Badge>
            <Badge variant="new">Exemple : nouveauté</Badge>
            <Badge variant="inStock">Exemple : disponible</Badge>
            <Badge variant="outOfStock">Exemple : indisponible</Badge>
          </div>
          <p className="mt-2 text-sm text-atemi-muted">Ces libellés illustrent les styles et ne reflètent pas l’état d’un produit.</p>
        </Section>

        <Section title="Prix et évaluations">
          <p className="text-sm text-atemi-muted">
            Le composant de prix n’affiche que les montants fournis par les données produit; aucun prix fictif n’est utilisé dans cet aperçu.
          </p>
          <div className="mt-3">
            <Rating value={undefined} count={undefined} />
            <p className="text-sm text-atemi-muted">Les avis restent masqués tant qu’aucune donnée authentique n’est disponible.</p>
          </div>
        </Section>

        <Section title="Champs de formulaire">
          <div className="grid gap-4 md:grid-cols-3">
            <TextField id="sample-name" label="Nom" placeholder="Saisie" />
            <TextField id="sample-invalid" label="Champ en erreur" error="Vérifiez cette information." />
            <SelectField id="sample-select" label="Choix">
              <option value="">Sélectionner</option>
              <option value="one">Option de démonstration</option>
            </SelectField>
            <CheckboxField id="sample-check" label="Case à cocher" hint="Texte d’aide facultatif." />
          </div>
        </Section>

        <Section title="Bannières et états">
          <div className="space-y-3">
            <Banner variant="info" title="Information">Message neutre sans promesse commerciale.</Banner>
            <Banner variant="success">État de succès, à afficher après une action réelle.</Banner>
            <Banner variant="warning">Avertissement de validation.</Banner>
            <Banner variant="error" title="Erreur">Message compréhensible, sans détail technique sensible.</Banner>
            <EmptyState title="Aucun résultat" description="État vide à relier au résultat réel d’une recherche." />
            <ErrorState description="Erreur de chargement à relier à l’état réel du service." />
            <Skeleton className="h-20 w-full" />
          </div>
        </Section>

        <Section title="Réassurance" description="Les éléments doivent venir d’avantages vérifiés et configurés par le métier.">
          <TrustBar items={[]} />
          <p className="text-sm text-atemi-muted">Aucun engagement factice n’est prérempli.</p>
        </Section>

        <Section title="Contenu structuré">
          <AccordionItem title="Informations complémentaires">
            Contenu repliable accessible, sans contenu métier ajouté par défaut.
          </AccordionItem>
        </Section>

        <Section title="Interactions">
          <InteractiveShowcase />
        </Section>
      </Container>
    </main>
  );
}
