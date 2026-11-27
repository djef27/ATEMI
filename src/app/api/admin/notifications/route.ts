import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { withAdminAuth } from '@/lib/auth-helpers';

const notificationActionSchema = z.object({
  order_id: z.string().uuid(),
  action: z.enum(['read', 'processed']),
});

export const PATCH = withAdminAuth(async (request, { supabase, userId }) => {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ success: false, error: 'Body invalide' }, { status: 400 });
  }

  const parsed = notificationActionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ success: false, error: 'Requête invalide' }, { status: 400 });
  }

  const patch =
    parsed.data.action === 'processed'
      ? {
          is_read: true,
          is_processed: true,
          processed_at: new Date().toISOString(),
          processed_by: userId,
        }
      : { is_read: true };

  const { error } = await supabase
    .from('notifications')
    .update(patch)
    .eq('order_id', parsed.data.order_id)
    .eq('notification_type', 'new_order_admin');

  if (error) {
    return NextResponse.json({ success: false, error: 'Impossible de mettre à jour la notification' }, { status: 500 });
  }

  return NextResponse.json({ success: true });
});
