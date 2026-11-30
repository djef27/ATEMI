import '@testing-library/jest-dom';
import { render } from '@testing-library/react';
import type { AnchorHTMLAttributes, ReactNode } from 'react';
import RegisterPage from '@/app/(auth)/register/page';

jest.mock('next/link', () => ({
  __esModule: true,
  default: ({ href, children, ...props }: AnchorHTMLAttributes<HTMLAnchorElement> & { href: string; children: ReactNode }) => (
    <a href={href} {...props}>{children}</a>
  ),
}));

jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: jest.fn(), refresh: jest.fn() }),
}));

jest.mock('@/lib/supabase/client', () => ({
  createClient: () => ({
    auth: {
      signUp: jest.fn(),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe: jest.fn() } } }),
      getSession: jest.fn().mockResolvedValue({ data: { session: null } }),
    },
    from: () => ({ upsert: jest.fn() }),
  }),
}));

describe('UX-20 — libellé unique du champ téléphone', () => {
  it('n’associe qu’un seul libellé au champ téléphone', () => {
    const { container } = render(<RegisterPage />);
    const phoneLabels = container.querySelectorAll('label[for="phone"]');
    expect(phoneLabels).toHaveLength(1);
  });
});
