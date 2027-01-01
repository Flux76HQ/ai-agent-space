/// <reference lib="webworker" />
import { preference, resolveLanguage, languageCache, languagePath } from './language'
import { nlNotifications } from './nl'
import { enNotifications } from './en'

declare const self: ServiceWorkerGlobalScope
const messages = { nl: nlNotifications, en: enNotifications }

async function workerMessages() {
  const fallback = resolveLanguage('auto', self.navigator.languages)
  try {
    const stored = await self.caches.match(languagePath, { cacheName: languageCache })
    return messages[
      resolveLanguage(preference(stored ? await stored.text() : null), self.navigator.languages)
    ]
  } catch {
    console.warn(messages[fallback].languageStorage)
    return messages[fallback]
  }
}

self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()))

// Do not put authenticated pages, events or chat in a service worker cache.
self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url)
  if (
    event.request.mode !== 'navigate' ||
    url.origin !== self.location.origin ||
    url.pathname !== '/'
  )
    return
  event.respondWith(
    fetch(event.request).catch(async () => {
      const t = await workerMessages()
      return new Response(`${t.title}\n\n${t.offline}`, {
        headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' },
      })
    }),
  )
})

self.addEventListener('push', (event) => {
  const data = event.data?.json()
  const chat = data?.kind === 'chat'
  const count = data?.count
  event.waitUntil(
    workerMessages().then(async (t) => {
      const display = self.registration.showNotification(t.title, {
        icon: '/icon-192.png',
        body: chat ? t.pushChat : t.pushRequest,
        tag: chat ? 'chat' : 'request',
      })
      const badge =
        Number.isSafeInteger(count) && count > 0 && 'setAppBadge' in self.navigator
          ? self.navigator.setAppBadge(count).catch(() => console.warn(t.badgeError))
          : undefined
      await Promise.all([display, badge])
    }),
  )
})

self.addEventListener('notificationclick', (event) => {
  const target = event.notification.tag === 'chat' ? '#chat' : '#requests'
  event.notification.close()
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
      const client = windows.find((item) => new URL(item.url).pathname === '/')
      if (!client) return self.clients.openWindow('/' + target)
      client.postMessage(target)
      return client.focus()
    })(),
  )
})
