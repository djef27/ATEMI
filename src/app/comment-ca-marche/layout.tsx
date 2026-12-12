import type { Metadata } from 'next';
import { getAppUrl } from '@/lib/app-url';

export const metadata: Metadata = {
  title: 'Comment Ça Marche',
  description: 'Découvrez comment fonctionne Atémi. Les moyens de paiement et les options de livraison dépendent du pays et de la zone sélectionnés.',
  alternates: { canonical: `${getAppUrl()}/comment-ca-marche` },
};

export default function CommentCaMarcheLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
