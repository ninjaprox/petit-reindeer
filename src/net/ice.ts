const FALLBACK: RTCIceServer[] = [{ urls: 'stun:stun.cloudflare.com:3478' }]

/** ICE servers from the TURN endpoint, or STUN only when it is unavailable. */
export function parseIceServers(data: unknown): RTCIceServer[] {
  const servers = (data as { iceServers?: RTCIceServer[] } | null)?.iceServers
  return Array.isArray(servers) && servers.length > 0 ? servers : FALLBACK
}

let pending: Promise<RTCIceServer[]> | null = null

export function iceServers(): Promise<RTCIceServer[]> {
  pending ??= fetch('/api/turn')
    .then((res) => (res.ok ? res.json() : null))
    .then(parseIceServers)
    .catch(() => FALLBACK)
  return pending
}
