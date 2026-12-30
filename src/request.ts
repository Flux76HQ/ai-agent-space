export const installedMode = () =>
  matchMedia('(display-mode: standalone)').matches ||
  ('standalone' in navigator && navigator.standalone === true)

export function sessionHeaders(): Record<string, string> {
  return installedMode() ? { 'X-Space-Mode': 'standalone' } : {}
}

// EventSource, images and downloads cannot set custom request headers.
export function sessionUrl(path: string) {
  return installedMode() ? `${path}${path.includes('?') ? '&' : '?'}pwa=1` : path
}

export async function request<T>(path: string, body?: unknown): Promise<T> {
  const response = await fetch(
    path,
    body === undefined
      ? { cache: 'no-store', headers: sessionHeaders() }
      : {
          method: 'POST',
          headers: { ...sessionHeaders(), 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        },
  )
  if (!response.ok) throw Error(`HTTP ${response.status}`)
  return response.json()
}
