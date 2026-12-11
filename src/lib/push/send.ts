import webpush from 'web-push'
import type { SupabaseClient } from '@supabase/supabase-js'

/**
 * Server-side Web Push for new-message notifications.
 *
 * Needs three env vars (generate the key pair once with
 * `npx web-push generate-vapid-keys`):
 *   VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT (mailto: or https: URL)
 * When any is missing, push is silently disabled.
 */

export interface PushPayload {
  title: string
  body: string
  /** Path the notification opens when clicked. */
  url: string
  /** Same tag = the device replaces the old alert instead of stacking. */
  tag: string
}

let configured: boolean | null = null

export function getVapidPublicKey(): string | null {
  return process.env.VAPID_PUBLIC_KEY || null
}

function ensureConfigured(): boolean {
  if (configured !== null) return configured
  const publicKey = process.env.VAPID_PUBLIC_KEY
  const privateKey = process.env.VAPID_PRIVATE_KEY
  const subject = process.env.VAPID_SUBJECT
  if (!publicKey || !privateKey || !subject) {
    configured = false
    return false
  }
  webpush.setVapidDetails(subject, publicKey, privateKey)
  configured = true
  return true
}

interface SubscriptionRow {
  id: string
  endpoint: string
  p256dh: string
  auth: string
}

/**
 * Send `payload` to every device subscribed under `accountId`.
 * Never throws — push is best-effort and must not break the webhook.
 */
export async function sendPushToAccount(
  admin: SupabaseClient,
  accountId: string,
  payload: PushPayload,
): Promise<void> {
  try {
    if (!ensureConfigured()) return

    const { data, error } = await admin
      .from('push_subscriptions')
      .select('id, endpoint, p256dh, auth')
      .eq('account_id', accountId)
    if (error || !data?.length) {
      if (error) console.error('[push] could not load subscriptions:', error.message)
      return
    }

    const body = JSON.stringify(payload)
    const gone: string[] = []

    await Promise.all(
      (data as SubscriptionRow[]).map(async (sub) => {
        try {
          await webpush.sendNotification(
            { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
            body,
            { TTL: 60 * 60, urgency: 'high', topic: payload.tag.slice(0, 32) },
          )
        } catch (err) {
          const status = (err as { statusCode?: number }).statusCode
          // 404 / 410: the browser dropped the subscription (uninstalled,
          // permission revoked, expired). Forget it.
          if (status === 404 || status === 410) gone.push(sub.id)
          else console.error('[push] send failed:', status, (err as Error).message)
        }
      }),
    )

    if (gone.length > 0) {
      await admin.from('push_subscriptions').delete().in('id', gone)
    }
  } catch (err) {
    console.error('[push] unexpected error:', err)
  }
}
