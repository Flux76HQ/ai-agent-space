import { useEffect, useState } from 'react'
import { X } from 'lucide-react'
import { mdiBellOutline, mdiBellOffOutline, mdiCellphoneArrowDown } from '@mdi/js'
import { Mdi } from './Mdi'
import { useLanguage } from './i18n'
import { messages } from './language'
import { installedMode, request } from './request'
import workerUrl from './sw.ts?worker&url'

interface InstallPrompt extends Event {
  prompt(): Promise<unknown>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}
const installEvent = 'beforeinstallprompt'
export const ios =
  /iPhone|iPad|iPod/.test(navigator.userAgent) ||
  (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
let pendingInstall: InstallPrompt | undefined
const reminderKey = 'space-install-after'
const currentText = () => (document.documentElement.lang === 'nl' ? messages.nl : messages.en)
function remindAfter(value: number) {
  try {
    localStorage.setItem(reminderKey, String(value))
  } catch {
    console.warn(currentText().reminderStorage)
  }
}
function reminderDue() {
  try {
    return Date.now() >= Number(localStorage.getItem(reminderKey))
  } catch {
    return true
  }
}
window.addEventListener('appinstalled', () => {
  pendingInstall = undefined
  remindAfter(Number.MAX_SAFE_INTEGER)
})
function isPrompt(event: Event): event is InstallPrompt {
  return 'prompt' in event && typeof event.prompt === 'function'
}
window.addEventListener(installEvent, (event) => {
  if (isPrompt(event)) {
    event.preventDefault()
    pendingInstall = event
  }
})
const worker =
  import.meta.env.PROD && 'serviceWorker' in navigator
    ? navigator.serviceWorker
        .register(workerUrl, { scope: '/', updateViaCache: 'none' })
        .then(() => navigator.serviceWorker.ready)
        .catch(() => {
          console.warn(currentText().pushError)
          return undefined
        })
    : undefined
navigator.serviceWorker?.addEventListener('message', ({ data }) => {
  if (data === '#chat' || data === '#requests') location.hash = data
})

export function useBadge(requests: number, unread: number) {
  const { t } = useLanguage()
  useEffect(() => {
    const count = requests + unread
    function sync() {
      document.title = count ? `(${count}) ${t.title}` : t.title
      if ('setAppBadge' in navigator) {
        const update = count ? navigator.setAppBadge(count) : navigator.clearAppBadge()
        void update.catch(() => console.warn(t.badgeError))
      }
      if (document.visibilityState === 'visible' && worker) {
        void worker
          .then(async (registration) => {
            if (!registration?.getNotifications) return
            for (const alert of await registration.getNotifications()) {
              if ((alert.tag === 'chat' && !unread) || (alert.tag === 'request' && !requests))
                alert.close()
            }
          })
          .catch(() => console.warn(t.badgeError))
      }
    }
    sync()
    document.addEventListener('visibilitychange', sync)
    return () => {
      document.removeEventListener('visibilitychange', sync)
      document.title = t.title
    }
  }, [requests, unread, t])
}

export async function clearDevice() {
  try {
    await navigator.clearAppBadge?.()
    const registration = await navigator.serviceWorker?.getRegistration()
    const subscription = await registration?.pushManager?.getSubscription()
    await subscription?.unsubscribe()
    for (const notification of (await registration?.getNotifications()) ?? []) notification.close()
  } catch {
    console.warn(currentText().pushError)
  }
}

const route = '/api/v1/push'
export function InstallOffer({ banner = false }: { banner?: boolean }) {
  const { t } = useLanguage()
  const [installed, setInstalled] = useState(installedMode)
  const [prompt, setPrompt] = useState(pendingInstall)
  const [show, setShow] = useState(reminderDue)
  const [help, explain] = useState(false)
  const android = /Android/.test(navigator.userAgent)
  const manual = ios ? t.installApple : android ? t.installAndroid : t.installDesktop
  useEffect(() => {
    const offer = () => setPrompt(pendingInstall)
    const done = () => setInstalled(true)
    const consumed = () => {
      setPrompt(undefined)
      setShow(false)
    }
    window.addEventListener(installEvent, offer)
    window.addEventListener('appinstalled', done)
    window.addEventListener('space-install-consumed', consumed)
    return () => {
      window.removeEventListener(installEvent, offer)
      window.removeEventListener('appinstalled', done)
      window.removeEventListener('space-install-consumed', consumed)
    }
  }, [])
  function dismiss() {
    setShow(false)
    remindAfter(Date.now() + 7 * 86400_000)
  }
  async function install() {
    if (!prompt) return explain(!help)
    pendingInstall = undefined
    try {
      await prompt.prompt()
      const { outcome } = await prompt.userChoice
      if (outcome === 'dismissed') dismiss()
      else setInstalled(true)
      window.dispatchEvent(new Event('space-install-consumed'))
    } catch {
      setPrompt(undefined)
      explain(true)
    }
  }
  if (installed || !worker || (banner && !show)) return null
  return (
    <div className={banner ? 'install-offer' : ''}>
      <div className="row">
        {banner && <span className="grow">{t.installNotice}</span>}
        <button className="row" onClick={() => void install()}>
          <Mdi path={mdiCellphoneArrowDown} size={18} />
          {t.install}
        </button>
        {banner && (
          <button className="icon" onClick={dismiss} aria-label={t.installLater}>
            <X />
          </button>
        )}
      </div>
      {help && <p role="status">{manual}</p>}
    </div>
  )
}

export function AppOptions({ demo }: { demo: boolean }) {
  const { t } = useLanguage()
  const [subscription, setSubscription] = useState<PushSubscription | null>(null)
  const [publicKey, setKey] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(false)
  const supported = worker && 'PushManager' in window && 'Notification' in window
  useEffect(() => {
    if (!supported || demo) return
    async function status() {
      const registration = await worker
      if (!registration) throw Error(t.pushUnavailable)
      const existing = await registration.pushManager.getSubscription()
      const settings = await request<{ publicKey: string; subscribed: boolean }>(route)
      setKey(settings.publicKey)
      if (settings.subscribed && existing) setSubscription(existing)
    }
    void status().catch(() => setError(true))
  }, [supported, demo])
  async function toggle() {
    setBusy(true)
    setError(false)
    try {
      if (subscription) {
        await request(route, { disable: true })
        setSubscription(null)
        await subscription.unsubscribe()
        return
      }
      if ((await Notification.requestPermission()) !== 'granted') return
      const registration = await worker
      if (!registration) throw Error(t.pushUnavailable)
      const manager = registration.pushManager
      const existing = await manager.getSubscription()
      if (existing) await existing.unsubscribe()
      const applicationServerKey = Uint8Array.from(
        atob(publicKey.replace(/-/g, '+').replace(/_/g, '/')),
        (c) => c.charCodeAt(0),
      )
      const next = await manager.subscribe({ userVisibleOnly: true, applicationServerKey })
      const { endpoint, keys } = next.toJSON()
      await request(route, { endpoint, keys })
      setSubscription(next)
    } catch {
      setError(true)
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="app-options">
      <InstallOffer />
      {!demo &&
        (supported ? (
          <>
            <button
              disabled={
                !publicKey || busy || (!subscription && Notification.permission === 'denied')
              }
              onClick={() => void toggle()}
            >
              <Mdi path={subscription ? mdiBellOffOutline : mdiBellOutline} />
              {subscription ? t.pushOff : t.pushOn}
            </button>
            <small>{Notification.permission === 'denied' ? t.pushBlocked : t.pushInfo}</small>
          </>
        ) : (
          <small>{t.pushUnavailable}</small>
        ))}
      {error && <p role="alert">{t.pushError}</p>}
    </div>
  )
}
