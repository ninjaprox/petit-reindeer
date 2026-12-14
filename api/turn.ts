import type { IncomingMessage, ServerResponse } from 'node:http'

const TURN_API = 'https://rtc.live.cloudflare.com/v1/turn/keys'
const TTL_SECONDS = 86400
const CACHE_MS = 60 * 60 * 1000

let cached: { body: string; expires: number } | null = null

/**
 * Vercel function: mints short-lived Cloudflare TURN credentials so the TURN key
 * never reaches the browser. Falls back to an error the client can ignore.
 */
export default async function handler(_req: IncomingMessage, res: ServerResponse) {
  res.setHeader('content-type', 'application/json')
  res.setHeader('cache-control', 'no-store')

  const keyId = process.env.TURN_KEY_ID
  const token = process.env.TURN_KEY_API_TOKEN
  if (!keyId || !token) {
    res.statusCode = 503
    res.end(JSON.stringify({ error: 'TURN is not configured' }))
    return
  }

  if (cached && cached.expires > Date.now()) {
    res.statusCode = 200
    res.end(cached.body)
    return
  }

  try {
    const upstream = await fetch(`${TURN_API}/${keyId}/credentials/generate-ice-servers`, {
      method: 'POST',
      headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
      body: JSON.stringify({ ttl: TTL_SECONDS }),
    })
    if (!upstream.ok) throw new Error(`Cloudflare TURN responded ${upstream.status}`)
    const body = await upstream.text()
    cached = { body, expires: Date.now() + CACHE_MS }
    res.setHeader('cache-control', 'public, max-age=300')
    res.statusCode = 200
    res.end(body)
  } catch (error) {
    res.statusCode = 502
    res.end(JSON.stringify({ error: error instanceof Error ? error.message : 'TURN unavailable' }))
  }
}
