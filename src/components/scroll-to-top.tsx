'use client';

import { useState, useEffect } from 'react';
import { usePathname } from 'next/navigation';
import { ArrowUp } from 'lucide-react';

export default function ScrollToTop() {
  const pathname = usePathname() || '';
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const onScroll = () => setVisible(window.scrollY > 400);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  // Admin and vendor shells already own the bottom of the viewport with their
  // mobile navigation bar; a second fixed button would compete for z-index.
  const inDashboardShell = pathname.startsWith('/admin') || pathname.startsWith('/vendor');
  if (!visible || inDashboardShell) return null;

  return (
    <button
      onClick={() =>
        window.scrollTo({
          top: 0,
          behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
        })
      }
      className="fixed bottom-6 left-6 z-50 w-11 h-11 rounded-full bg-primary-900 text-white shadow-lg hover:bg-primary-800 transition-[background-color,box-shadow] flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:ring-offset-2"
      aria-label="Retour en haut"
    >
      <ArrowUp className="w-5 h-5" aria-hidden="true" />
    </button>
  );
}
