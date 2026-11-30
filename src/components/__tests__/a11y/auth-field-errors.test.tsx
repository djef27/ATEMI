import '@testing-library/jest-dom';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { AnchorHTMLAttributes, ReactNode } from 'react';
import LoginPage from '@/app/(auth)/login/page';
import RegisterPage from '@/app/(auth)/register/page';
import ResetPasswordPage from '@/app/(auth)/reset-password/page';

const mockSignInWithPassword = jest.fn();
const mockSignUp = jest.fn();
const mockUpdateUser = jest.fn();
const mockPush = jest.fn();
const mockGetSession = jest.fn();

jest.mock('next/link', () => ({
  __esModule: true,
  default: ({ href, children, ...props }: AnchorHTMLAttributes<HTMLAnchorElement> & { href: string; children: ReactNode }) => (
    <a href={href} {...props}>{children}</a>
  ),
}));

jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: mockPush, refresh: jest.fn() }),
  useSearchParams: () => ({ get: () => null }),
}));

jest.mock('@/lib/supabase/client', () => ({
  createClient: () => ({
    auth: {
      signInWithPassword: (...args: unknown[]) => mockSignInWithPassword(...args),
      signUp: (...args: unknown[]) => mockSignUp(...args),
      updateUser: (...args: unknown[]) => mockUpdateUser(...args),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe: jest.fn() } } }),
      getSession: () => mockGetSession(),
    },
    from: () => ({ upsert: jest.fn().mockResolvedValue({ error: null }) }),
  }),
}));

describe('UX-19 — erreurs d’authentification reliées aux champs', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockGetSession.mockResolvedValue({ data: { session: { user: { id: 'u1' } } } });
    mockSignInWithPassword.mockResolvedValue({ error: { message: 'Invalid login credentials' } });
    mockSignUp.mockResolvedValue({ data: { user: null }, error: { message: 'User already registered' } });
    mockUpdateUser.mockResolvedValue({ error: null });
  });

  it('relie l’erreur de connexion aux champs email et mot de passe', async () => {
    render(<LoginPage />);
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'user@example.com' } });
    fireEvent.change(screen.getByLabelText('Mot de passe'), { target: { value: 'wrong' } });
    fireEvent.click(screen.getByRole('button', { name: 'Se connecter' }));

    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Email ou mot de passe incorrect'));
    const alert = screen.getByRole('alert');
    expect(alert).toHaveAttribute('id', 'login-error');
    for (const label of ['Email', 'Mot de passe']) {
      const input = screen.getByLabelText(label);
      expect(input).toHaveAttribute('aria-invalid', 'true');
      expect(input).toHaveAttribute('aria-describedby', 'login-error');
    }
  });

  it('relie l’erreur d’inscription au champ email', async () => {
    render(<RegisterPage />);
    fireEvent.change(screen.getByLabelText('Prénom'), { target: { value: 'Ada' } });
    fireEvent.change(screen.getByLabelText('Nom'), { target: { value: 'Lovelace' } });
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'ada@example.com' } });
    fireEvent.change(screen.getByLabelText('Téléphone'), { target: { value: '0123456789' } });
    fireEvent.change(screen.getByLabelText('Mot de passe'), { target: { value: 'secret123' } });
    fireEvent.change(screen.getByLabelText('Confirmer le mot de passe'), { target: { value: 'secret123' } });
    fireEvent.click(screen.getByRole('button', { name: 'Créer mon compte' }));

    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Un compte existe déjà avec cet email'));
    const email = screen.getByLabelText('Email');
    expect(screen.getByRole('alert')).toHaveAttribute('id', 'register-error');
    expect(email).toHaveAttribute('aria-invalid', 'true');
    expect(email).toHaveAttribute('aria-describedby', 'register-error');
  });

  it('relie l’erreur de confirmation au champ confirmPassword', async () => {
    render(<RegisterPage />);
    fireEvent.change(screen.getByLabelText('Prénom'), { target: { value: 'Ada' } });
    fireEvent.change(screen.getByLabelText('Nom'), { target: { value: 'Lovelace' } });
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'ada@example.com' } });
    fireEvent.change(screen.getByLabelText('Téléphone'), { target: { value: '0123456789' } });
    fireEvent.change(screen.getByLabelText('Mot de passe'), { target: { value: 'secret123' } });
    fireEvent.change(screen.getByLabelText('Confirmer le mot de passe'), { target: { value: 'different123' } });
    fireEvent.click(screen.getByRole('button', { name: 'Créer mon compte' }));

    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Les mots de passe ne correspondent pas'));
    const confirm = screen.getByLabelText('Confirmer le mot de passe');
    expect(confirm).toHaveAttribute('aria-invalid', 'true');
    expect(confirm).toHaveAttribute('aria-describedby', 'register-error');
  });

  it('relie l’erreur de réinitialisation au champ concerné', async () => {
    render(<ResetPasswordPage />);
    await waitFor(() => expect(screen.queryByRole('status')).not.toBeInTheDocument());
    fireEvent.change(screen.getByLabelText('Nouveau mot de passe'), { target: { value: '123' } });
    fireEvent.change(screen.getByLabelText('Confirmer le mot de passe'), { target: { value: '123' } });
    fireEvent.click(screen.getByRole('button', { name: 'Mettre à jour' }));

    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('au moins 6 caractères'));
    const password = screen.getByLabelText('Nouveau mot de passe');
    expect(screen.getByRole('alert')).toHaveAttribute('id', 'reset-error');
    expect(password).toHaveAttribute('aria-invalid', 'true');
    expect(password).toHaveAttribute('aria-describedby', 'reset-error');
  });
});
