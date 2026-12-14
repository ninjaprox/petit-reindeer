import type { IncomingMessage, ServerResponse } from 'node:http'

const TURN_API = 'https://rtc.live.cloudflare.com/v1/turn/keys'
// Credentials outlive the cache by an hour, so a client never receives one
// with less than an hour left. Short lifetimes bound what a leaked one is worth.
const TTL_SECONDS = 7200
const CACHE_MS = 60 * 60 * 1000
const LIMIT = 5
const WINDOW_MS = 60_000
const MAX_CLIENTS = 1000

let cached: { body: string; expires: number } | null = null

const hits = new Map<string, { count: number; reset: number }>()

/**
 * Fixed-window limit per client. Returns seconds to wait, or 0 when allowed.
 * shortcut: in-memory and per instance, move to Vercel Firewall or KV for a global limit.
 */
export function rateLimited(key: string, now = Date.now()): number {
  if (hits.size > MAX_CLIENTS) {
    for (const [k, v] of hits) if (v.reset <= now) hits.delete(k)
    // Still over the cap: drop the oldest windows so memory stays bounded.
    for (const k of hits.keys()) {
      if (hits.size <= MAX_CLIENTS) break
      hits.delete(k)
    }
  }
  const entry = hits.get(key)
  if (!entry || entry.reset <= now) {
    hits.set(key, { count: 1, reset: now + WINDOW_MS })
    return 0
  }
  if (entry.count >= LIMIT) return Math.ceil((entry.reset - now) / 1000)
  entry.count++
  return 0
}

/**
 * Vercel function: mints short-lived Cloudflare TURN credentials so the TURN key
 * never reaches the browser. Falls back to an error the client can ignore.
 */
export default async function handler(req: IncomingMessage, res: ServerResponse) {
  res.setHeader('content-type', 'application/json')
  res.setHeader('cache-control', 'no-store')

  if (req.method !== 'GET') {
    res.setHeader('allow', 'GET')
    res.statusCode = 405
    res.end(JSON.stringify({ error: 'Method not allowed' }))
    return
  }

  const site = req.headers['sec-fetch-site']
  if (site && site !== 'same-origin' && site !== 'none') {
    res.statusCode = 403
    res.end(JSON.stringify({ error: 'Forbidden' }))
    return
  }

  const forwarded = req.headers['x-forwarded-for']
  const ip = (Array.isArray(forwarded) ? forwarded[0] : forwarded)?.split(',')[0]?.trim()
  const wait = rateLimited(ip || req.socket.remoteAddress || 'unknown')
  if (wait > 0) {
    res.setHeader('retry-after', String(wait))
    res.statusCode = 429
    res.end(JSON.stringify({ error: 'Too many requests' }))
    return
  }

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
