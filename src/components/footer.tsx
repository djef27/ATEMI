import { getHomeCategories } from '@/lib/supabase/queries';
import { getContactConfig, getSocialLinks } from '@/lib/site-config';
import FooterInner from './footer-inner';

export default async function Footer() {
  let categories: Array<{ id: string; name: string; slug: string }> = [];
  try {
    categories = await getHomeCategories();
  } catch {
    // Keep the footer available when the catalogue service is unreachable.
  }

  return (
    <FooterInner
      categories={categories}
      contact={getContactConfig()}
      social={getSocialLinks()}
    />
  );
}
