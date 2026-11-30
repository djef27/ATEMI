import fs from 'fs';
import path from 'path';

const config = fs.readFileSync(path.join(process.cwd(), 'next.config.mjs'), 'utf-8');

describe('ARCH-005 — security response headers', () => {
  it('sets Cross-Origin-Opener-Policy and Cross-Origin-Resource-Policy to same-origin', () => {
    // Next config declares headers as a `key` / `value` pair, not as an
    // object literal keyed by the header name.
    expect(config).toMatch(/Cross-Origin-Opener-Policy['"][\s\S]{0,80}?['"]same-origin['"]/);
    expect(config).toMatch(/Cross-Origin-Resource-Policy['"][\s\S]{0,80}?['"]same-origin['"]/);
  });

  it('adds the preload directive to HSTS', () => {
    expect(config).toMatch(
      /['"]Strict-Transport-Security['"][\s\S]*?max-age=31536000; includeSubDomains; preload/
    );
  });

  it("declares object-src 'none' in the CSP", () => {
    expect(config).toMatch(/object-src 'none'/);
  });

  it('does not enable COEP require-corp before third-party embeds are verified', () => {
    expect(config).not.toMatch(/Cross-Origin-Embedder-Policy/);
    expect(config).not.toMatch(/require-corp/);
  });

  it('keeps unsafe-eval dev-only and preserves the KKiaPay widget sources', () => {
    const scriptSourceLine =
      config.split('\n').find((line) => line.includes("script-src 'self'")) ?? '';

    expect(scriptSourceLine).toMatch(/process\.env\.NODE_ENV\s*!==\s*'production'/);
    expect(scriptSourceLine).toMatch(/'unsafe-eval'/);
    expect(config).toMatch(/script-src[\s\S]*?https:\/\/cdn\.kkiapay\.me/);
    expect(config).toMatch(/frame-src[\s\S]*?https:\/\/widget-v3\.kkiapay\.me/);
  });

  it('limits remote image hosts to Supabase only (UX-39)', () => {
    expect(config).not.toMatch(/images\.unsplash\.com/);
    expect(config).not.toMatch(/images\.pexels\.com/);
    expect(config.match(/hostname:/g)).toHaveLength(1);
    expect(config).toContain("hostname: '*.supabase.co'");
  });

  it('does not grant CSP img-src or connect-src to unused photo CDNs (UX-39)', () => {
    const imgSourceLine = config.split('\n').find((line) => line.includes('img-src')) ?? '';
    const connectSourceLine = config.split('\n').find((line) => line.includes('connect-src')) ?? '';

    expect(imgSourceLine).not.toMatch(/unsplash|pexels/);
    expect(connectSourceLine).not.toMatch(/unsplash|pexels/);
    expect(imgSourceLine).toContain('https://*.supabase.co');
    expect(connectSourceLine).toContain('https://*.supabase.co');
  });
});
