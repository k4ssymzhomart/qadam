// Sends to Telegram what the database has queued (P7 §5.7). An action that notifies calls `after(flushTelegram)`, so nobody
// waits for it; the tick calls it with a budget of its own.
import 'server-only'
import { telegramSendingEnabled } from '@/features/telegram/config'
import { createAdminClient } from '@/lib/supabase/admin'

export async function flushTelegram({ budgetMs = 240_000 }: { budgetMs?: number } = {}): Promise<{
  sent: number
  failed: number
}> {
  if (!telegramSendingEnabled()) return { sent: 0, failed: 0 } // Never claim what cannot be sent.
  // grammY and the messages load here: every action of the app imports this file, and most deployments have no bot.
  const [{ flush }, { telegramApi }] = await Promise.all([
    import('@/features/telegram/flush'),
    import('@/features/telegram/api'),
  ])
  return flush(createAdminClient(), telegramApi(), budgetMs)
}
