import { render } from '@testing-library/react';
import GlobalError from '@/app/global-error';

const RAW_MESSAGE = 'Connexion DB échouée: secret-interne-63f1';

// @types/node declares NODE_ENV readonly; tests must override it explicitly.
const mutableEnv = process.env as unknown as Record<string, string | undefined>;

function renderError() {
  return render(
    <GlobalError
      error={{ message: RAW_MESSAGE, digest: 'digest-abc123' } as Error & { digest?: string }}
      reset={jest.fn()}
    />
  );
}

describe('UX-16: global-error message masking', () => {
  const originalNodeEnv = process.env.NODE_ENV;

  afterEach(() => {
    if (originalNodeEnv === undefined) delete mutableEnv.NODE_ENV;
    else mutableEnv.NODE_ENV = originalNodeEnv;
  });

  it('does not expose the raw error message in production', () => {
    mutableEnv.NODE_ENV = 'production';

    const { container } = renderError();

    expect(container.textContent).not.toContain(RAW_MESSAGE);
    expect(container.textContent).toContain('Une erreur est survenue');
    expect(container.textContent).toContain('digest-abc123');
  });

  it('keeps the raw error message available in development', () => {
    mutableEnv.NODE_ENV = 'development';

    const { container } = renderError();

    expect(container.textContent).toContain(RAW_MESSAGE);
  });
});
