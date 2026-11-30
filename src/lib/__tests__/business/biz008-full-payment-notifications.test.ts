import fs from 'fs';
import path from 'path';

jest.mock('@/lib/supabase/server', () => ({
  createAdminSupabaseClient: jest.fn(),
}));
jest.mock('@/lib/email', () => ({
  sendEmail: jest.fn(),
  paymentConfirmationEmail: jest.fn(() => ({ subject: '', html: '' })),
}));
jest.mock('@/lib/notifications/dispatcher', () => ({
  dispatchPendingNotifications: jest.fn(async () => ({ claimed: 0, sent: 0, retried: 0, failed: 0 })),
}));

import { buildFullPaymentNotifications } from '@/lib/payment/dispatch';

const read = (relativePath: string) =>
  fs.readFileSync(path.join(process.cwd(), relativePath), 'utf8');

describe('BIZ-008 — notifications vendeur/client pour full_payment', () => {
  it('construit les notifications vendeur, admin et client pour un paiement intégral payé', () => {
    const rows = buildFullPaymentNotifications({
      orderId: 'order-1',
      orderNumber: 'ATM-1',
      customerName: 'Client Test',
      customerPhone: '+22990000000',
      customerWhatsapp: null,
      amount: 12000,
      items: [{ productName: 'Sac', quantity: 2, lineTotal: 12000 }],
      vendors: [{
        id: 'vendor-1',
        phone: '+22991111111',
        whatsappNumber: null,
        items: [{ productName: 'Sac', quantity: 2, lineTotal: 12000 }],
      }],
      admins: [{ id: 'admin-1', phone: '+22992222222', whatsappNumber: null }],
    });

    expect(rows).toHaveLength(3);
    expect(rows.map((row) => row.notification_type).sort()).toEqual([
      'new_order_admin',
      'new_order_customer',
      'new_order_vendor',
    ]);
    for (const row of rows) {
      expect(row.order_id).toBe('order-1');
      expect(row.channel).toBe('whatsapp');
      expect(row.status).toBe('pending');
      expect(row.recipient_phone).toMatch(/^\+229/);
      expect(row.message).toContain('ATM-1');
    }
    expect(rows.find((row) => row.notification_type === 'new_order_vendor')?.recipient_vendor_id).toBe('vendor-1');
    expect(rows.find((row) => row.notification_type === 'new_order_admin')?.recipient_profile_id).toBe('admin-1');
    expect(rows.find((row) => row.notification_type === 'new_order_customer')?.recipient_vendor_id).toBeNull();
  });

  it('ignore les destinataires sans téléphone et ne duplique pas un même destinataire', () => {
    const rows = buildFullPaymentNotifications({
      orderId: 'order-2',
      orderNumber: 'ATM-2',
      customerName: 'Client Test',
      customerPhone: null,
      customerWhatsapp: null,
      amount: 5000,
      items: [],
      vendors: [
        { id: 'vendor-1', phone: null, whatsappNumber: null, items: [] },
        { id: 'vendor-2', phone: '+22990000000', whatsappNumber: '+22990000000', items: [] },
      ],
      admins:
        [{ id: 'admin-1', phone: null, whatsappNumber: null }],
    });

    expect(rows).toHaveLength(1);
    expect(rows[0].recipient_vendor_id).toBe('vendor-2');
  });

  it('émet les notifications manquantes depuis dispatch après la confirmation', () => {
    const dispatch = read('src/lib/payment/dispatch.ts');
    expect(dispatch).toContain('ensureFullPaymentNotifications');
    expect(dispatch).toMatch(/await\s+ensureFullPaymentNotifications\(/);
    expect(dispatch.indexOf('ensureFullPaymentNotifications(supabase')).toBeLessThan(
      dispatch.indexOf('await dispatchWhatsAppNotifications(supabase)')
    );
  });

  it('prépare la correction SQL de confirm_full_payment dans la migration non appliquée', () => {
    const sql = read('supabase/migrations/20261130140000_phase3_business_invariants.sql');
    expect(sql).toMatch(/^--\s*MIGRATION NON APPLIQUÉE/i);
    expect(sql).toMatch(/CREATE\s+OR\s+REPLACE\s+FUNCTION\s+public\.confirm_full_payment/i);
    expect(sql).toMatch(/'new_order_vendor'/i);
    expect(sql).toMatch(/'new_order_customer'/i);
    expect(sql).toMatch(/'new_order_admin'/i);
    expect(sql).toMatch(/not exists\s*\(/i);
  });
});
