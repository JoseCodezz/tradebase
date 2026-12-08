// lead-webhook: outside tools (Go High Level, Zapier, Make…) POST a new lead here.
//   POST https://<project>.supabase.co/functions/v1/lead-webhook?key=<company secret>
// The key can also be sent as an "x-tradebase-key" header. Accepts JSON or a
// regular form post. All mapping happens in the database function webhook_intake.
import { createClient } from 'npm:@supabase/supabase-js@2'

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

Deno.serve(async (req) => {
  if (req.method === 'GET') return json({ ok: true, hint: 'Send new leads here with POST.' })
  if (req.method !== 'POST') return json({ error: 'POST only' }, 405)

  const key = new URL(req.url).searchParams.get('key') ?? req.headers.get('x-tradebase-key') ?? ''
  if (!key) return json({ error: 'Missing key' }, 401)

  let payload: Record<string, unknown>
  const type = req.headers.get('content-type') ?? ''
  try {
    if (type.includes('application/json')) payload = await req.json()
    else if (type.includes('form')) payload = Object.fromEntries((await req.formData()).entries()) as Record<string, unknown>
    else { const text = await req.text(); payload = text ? JSON.parse(text) : {} }
  } catch {
    return json({ error: 'Could not read the lead. Send JSON or a form post.' }, 400)
  }
  if (Array.isArray(payload) || typeof payload !== 'object' || payload === null) return json({ error: 'Send one lead as an object' }, 400)

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } })
  const { data, error } = await admin.rpc('webhook_intake', { p_key: key, p_payload: payload })
  if (error) {
    if (error.code === '28000') return json({ error: 'Invalid key' }, 401)
    if (error.code === '22023') return json({ error: error.message }, 422)
    console.error('webhook_intake failed', error)
    return json({ error: 'Could not save the lead' }, 500)
  }
  return json(data)
})
