'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useAuth } from '@/contexts/auth-context';
import { LayoutDashboard, Package, ShoppingCart, ArrowLeft } from 'lucide-react';

const navItems = [
  { href: '/vendor', label: 'Dashboard', icon: LayoutDashboard },
  { href: '/vendor/produits', label: 'Mes produits', icon: Package },
  { href: '/vendor/commandes', label: 'Mes commandes', icon: ShoppingCart },
];

export default function VendorLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { profile } = useAuth();

  return (
    <div className="min-h-screen bg-[#FAFAF8] pb-safe lg:pb-0">
      <div className="flex">
        <aside className="hidden lg:block w-64 bg-white border-r border-primary-100 min-h-screen p-4">
          <div className="mb-6">
            <Link href="/" className="flex items-center gap-2 text-sm text-gray-500 hover:text-gray-700">
              <ArrowLeft className="w-4 h-4" aria-hidden="true" />
              Retour au site
            </Link>
          </div>

          <div className="mb-6 px-3 py-2 bg-primary-50 rounded-lg">
            <p className="text-sm font-medium text-primary-700">Espace Vendeur</p>
            <p className="text-xs text-primary-600 truncate">{profile?.full_name}</p>
          </div>

          <nav className="space-y-1">
            {navItems.map((item) => {
              const isActive = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                    isActive
                      ? 'bg-primary-100 text-primary-900'
                      : 'text-gray-600 hover:bg-primary-50 hover:text-[#1A1919]'
                  }`}
                >
                  <item.icon className="w-5 h-5" aria-hidden="true" />
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </aside>

        {/* Mobile bottom navigation, mirroring the admin shell. */}
        <nav
          aria-label="Navigation vendeur mobile"
          className="lg:hidden fixed bottom-0 left-0 right-0 z-50 bg-white border-t border-primary-100 pb-safe"
        >
          <div className="flex items-center justify-around h-14">
            {navItems.map((item) => {
              const isActive = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={isActive ? 'page' : undefined}
                  className={`flex flex-col items-center gap-1 px-3 py-1.5 text-xs font-medium transition-colors ${
                    isActive
                      ? 'text-primary-700'
                      : 'text-gray-500 hover:text-gray-700'
                  }`}
                >
                  <item.icon className="w-5 h-5" aria-hidden="true" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </div>
        </nav>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 pb-20 lg:pb-0">
          {children}
        </main>
      </div>
    </div>
  );
}
