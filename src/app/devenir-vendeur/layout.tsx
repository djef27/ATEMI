import type { Metadata } from 'next';
import { getAppUrl } from '@/lib/app-url';

export const metadata: Metadata = {
  title: 'Devenir Vendeur',
  description: 'Rejoignez Atémi comme vendeur. Les inscriptions et zones actuellement desservies sont indiquées sur le formulaire.',
  alternates: { canonical: `${getAppUrl()}/devenir-vendeur` },
};

export default function DevenirVendeurLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
