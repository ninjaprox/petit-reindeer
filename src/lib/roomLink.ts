/** Room code from an invite URL: `/join/CODE` or the legacy `?room=CODE`. */
export function roomCodeFromLocation(): string {
  const query = new URLSearchParams(location.search).get('room')
  if (query) return query.toUpperCase()
  const path = location.pathname.match(/^\/join\/([A-Za-z0-9]+)/)
  return path ? path[1].toUpperCase() : ''
}

export function inviteLink(code: string): string {
  return `${location.origin}/join/${code}`
}
