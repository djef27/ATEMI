import '@testing-library/jest-dom';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { AnchorHTMLAttributes, ReactNode } from 'react';
import ForgotPasswordPage from '@/app/(auth)/forgot-password/page';
import RecuPage from '@/app/recu/page';
import ContactPage from '@/app/contact/page';

const mockResetPasswordForEmail = jest.fn();
const mockRpc = jest.fn();

jest.mock('next/link', () => ({
  __esModule: true,
  default: ({ href, children, ...props }: AnchorHTMLAttributes<HTMLAnchorElement> & { href: string; children: ReactNode }) => (
    <a href={href} {...props}>{children}</a>
  ),
}));

jest.mock('@/lib/supabase/client', () => ({
  createClient: () => ({
    auth: { resetPasswordForEmail: (...args: unknown[]) => mockResetPasswordForEmail(...args) },
    rpc: (...args: unknown[]) => mockRpc(...args),
  }),
}));

describe('UX-21 — messages importants annoncés dynamiquement', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockResetPasswordForEmail.mockResolvedValue({ error: { message: 'échec' } });
    mockRpc.mockResolvedValue({ data: null, error: new Error('échec') });
    global.fetch = jest.fn().mockResolvedValue({
      json: () => Promise.resolve({ success: true }),
    }) as unknown as typeof fetch;
  });

  it('annonce l’erreur d’envoi du lien de réinitialisation', async () => {
    render(<ForgotPasswordPage />);
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'user@example.com' } });
    fireEvent.click(screen.getByRole('button', { name: 'Envoyer le lien' }));

    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent(/Erreur lors de l.envoi/));
  });

  it('annonce l’erreur de recherche du reçu', async () => {
    render(<RecuPage />);
    fireEvent.change(screen.getByLabelText('Numéro de commande'), { target: { value: 'CMD-1' } });
    fireEvent.change(screen.getByLabelText('Token de suivi (UUID)'), { target: { value: 'token-1' } });
    fireEvent.click(screen.getByRole('button', { name: 'Voir le reçu' }));

    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Reçu non trouvé'));
  });

  it('annonce la confirmation d’envoi du message de contact', async () => {
    render(<ContactPage />);
    fireEvent.change(screen.getByLabelText('Nom *'), { target: { value: 'Ada' } });
    fireEvent.change(screen.getByLabelText('Email *'), { target: { value: 'ada@example.com' } });
    fireEvent.change(screen.getByLabelText('Sujet *'), { target: { value: 'Bonjour' } });
    fireEvent.change(screen.getByLabelText('Message *'), { target: { value: 'Une question' } });
    fireEvent.click(screen.getByRole('button', { name: 'Envoyer' }));

    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Message envoyé'));
  });
});
