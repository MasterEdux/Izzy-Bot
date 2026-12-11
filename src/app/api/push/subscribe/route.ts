import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { getVapidPublicKey } from '@/lib/push/send'

/**
 * Web Push subscription management for the signed-in user's device.
 *
 *   GET    → { publicKey } — the VAPID key the browser subscribes with.
 *            Served at runtime so it needn't be baked in at build time.
 *   POST   → save / refresh this device's PushSubscription.
 *   DELETE → forget it (body: { endpoint }).
 */

async function requireUser() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  return { supabase, user }
}

export async function GET() {
  const { user } = await requireUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const publicKey = getVapidPublicKey()
  if (!publicKey) {
    return NextResponse.json(
      { error: 'Push notifications are not configured on the server (VAPID keys missing).' },
      { status: 503 },
    )
  }
  return NextResponse.json({ publicKey })
}

interface SubscriptionBody {
  endpoint?: string
  keys?: { p256dh?: string; auth?: string }
}

export async function POST(request: Request) {
  const { supabase, user } = await requireUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  let body: SubscriptionBody
  try {
    body = (await request.json()) as SubscriptionBody
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body.' }, { status: 400 })
  }
  const endpoint = body.endpoint
  const p256dh = body.keys?.p256dh
  const auth = body.keys?.auth
  if (!endpoint || !p256dh || !auth || !endpoint.startsWith('https://')) {
    return NextResponse.json({ error: 'Invalid push subscription.' }, { status: 400 })
  }

  const { data: profile } = await supabase
    .from('profiles')
    .select('account_id')
    .eq('user_id', user.id)
    .maybeSingle()
  const accountId = profile?.account_id as string | undefined
  if (!accountId) {
    return NextResponse.json(
      { error: 'Your profile is not linked to an account.' },
      { status: 403 },
    )
  }

  const { error } = await supabase.from('push_subscriptions').upsert(
    {
      account_id: accountId,
      user_id: user.id,
      endpoint,
      p256dh,
      auth,
      user_agent: request.headers.get('user-agent')?.slice(0, 300) ?? null,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'endpoint' },
  )
  if (error) {
    console.error('[push/subscribe] save failed:', error.message)
    return NextResponse.json({ error: 'Could not save the subscription.' }, { status: 500 })
  }
  return NextResponse.json({ success: true })
}

export async function DELETE(request: Request) {
  const { supabase, user } = await requireUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const body = (await request.json().catch(() => ({}))) as SubscriptionBody
  if (!body.endpoint) {
    return NextResponse.json({ error: 'Missing endpoint.' }, { status: 400 })
  }
  const { error } = await supabase
    .from('push_subscriptions')
    .delete()
    .eq('endpoint', body.endpoint)
    .eq('user_id', user.id)
  if (error) {
    return NextResponse.json({ error: 'Could not remove the subscription.' }, { status: 500 })
  }
  return NextResponse.json({ success: true })
}
