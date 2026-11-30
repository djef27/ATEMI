import '@testing-library/jest-dom';
import { act, render } from '@testing-library/react';
import type { AnchorHTMLAttributes, ReactNode } from 'react';
import AdminLayout from '@/app/admin/layout';

const captured: { interval?: () => unknown; realtime?: () => unknown; selectCount: number } = { selectCount: 0 };
let visible = true;
let focused = true;

interface QueryStub {
  eq: jest.Mock<QueryStub, []>;
  then: (resolve: (value: { count: number }) => void) => void;
}

interface ChannelStub {
  on: jest.Mock<ChannelStub, [string, unknown, () => unknown]>;
  subscribe: jest.Mock<ChannelStub, []>;
}

const query: QueryStub = {
  eq: jest.fn<QueryStub, []>(() => query),
  then: (resolve: (value: { count: number }) => void) => {
    captured.selectCount += 1;
    resolve({ count: 0 });
  },
};

const channel: ChannelStub = {
  on: jest.fn<ChannelStub, [string, unknown, () => unknown]>(() => channel),
  subscribe: jest.fn<ChannelStub, []>(() => channel),
};

jest.mock('next/link', () => ({
  __esModule: true,
  default: ({ href, children, ...props }: AnchorHTMLAttributes<HTMLAnchorElement> & { href: string; children: ReactNode }) => (
    <a href={href} {...props}>{children}</a>
  ),
}));

jest.mock('next/navigation', () => ({ usePathname: () => '/admin' }));
jest.mock('@/contexts/auth-context', () => ({
  useAuth: () => ({ user: { id: 'a1' }, profile: { full_name: 'Admin', role: 'admin' } }),
}));
jest.mock('@/lib/supabase/client', () => ({
  createClient: () => ({
    from: () => ({ select: () => query }),
    channel: () => channel,
    removeChannel: jest.fn(),
  }),
}));

describe('UX-32 — polling des notifications admin', () => {
  beforeEach(() => {
    captured.selectCount = 0;
    visible = true;
    focused = true;
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => !visible });
    document.hasFocus = jest.fn(() => focused);
    jest.spyOn(window, 'setInterval').mockImplementation(((fn: () => void) => {
      captured.interval = fn as unknown as () => unknown;
      return 1;
    }) as typeof window.setInterval);
    captured.realtime = undefined;
    channel.on.mockImplementation(((_event: string, _filter: unknown, callback: () => unknown) => {
      captured.realtime = callback;
      return channel;
    }) as typeof channel.on);
  });

  afterEach(() => jest.restoreAllMocks());

  it('ignore le polling et le realtime quand l’onglet est caché ou sans focus', async () => {
    await act(async () => { render(<AdminLayout><div>Admin</div></AdminLayout>); });
    captured.selectCount = 0;

    visible = false;
    act(() => { void captured.interval?.(); });
    act(() => { void captured.realtime?.(); });
    expect(captured.selectCount).toBe(0);

    visible = true;
    focused = false;
    act(() => { void captured.interval?.(); });
    act(() => { void captured.realtime?.(); });
    expect(captured.selectCount).toBe(0);
  });

  it('rafraîchit quand l’onglet redevient visible et au retour du focus', async () => {
    await act(async () => { render(<AdminLayout><div>Admin</div></AdminLayout>); });
    captured.selectCount = 0;

    focused = true;
    await act(async () => { await captured.interval?.(); });
    expect(captured.selectCount).toBe(1);

    await act(async () => { await captured.realtime?.(); });
    expect(captured.selectCount).toBe(2);
  });
});
