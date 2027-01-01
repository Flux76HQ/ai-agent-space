import { useEffect, useMemo, useState } from 'react'
import { ingest, view, type Space } from './events'
import { simulator, type Scenario } from './simulator'
import { useLanguage } from './i18n'
import { localizeSpace } from './language'
import { sessionUrl } from './request'

export function useFeed(demo: boolean, scenario: Scenario) {
  const { t, localizeCaption } = useLanguage()
  const [now, setTime] = useState(Date.now)
  const [store, set] = useState<Space>(() =>
    demo ? simulator(now, scenario, t)(now) : { agents: new Map() },
  )
  const [disconnected, mark] = useState(false)
  const [reconnect, retry] = useState(0)
  const [chat, setChat] = useState({ unread: 0, revision: 0 })
  const demoText = demo ? t : undefined
  useEffect(() => {
    if (demoText) {
      const run = simulator(Date.now(), scenario, demoText)
      const refresh = () => {
        const ms = Date.now()
        set(run(ms))
        setTime(ms)
      }
      refresh()
      const timer = setInterval(refresh, 5000)
      return () => clearInterval(timer)
    }
    const events = new EventSource(sessionUrl('/api/v1/live'))
    const update = (e: MessageEvent<string>) => {
      const batch: unknown = JSON.parse(e.data)
      if (!Array.isArray(batch)) throw Error('Invalid event batch')
      set((old) => batch.reduce<Space>(ingest, e.type === 'snapshot' ? { agents: new Map() } : old))
      setTime(Date.now())
      mark(false)
    }
    events.addEventListener('snapshot', update)
    events.addEventListener('update', update)
    events.addEventListener('unread', (event) =>
      setChat((old) => ({ unread: Number(event.data), revision: old.revision + 1 })),
    )
    let restart: number | undefined
    events.onerror = () => {
      mark(true)
      if (events.readyState === EventSource.CLOSED) {
        window.dispatchEvent(new Event('space-stream-closed'))
        restart = window.setTimeout(() => retry((n) => n + 1), 5000)
      }
    }
    const refresh = () => setTime(Date.now())
    const timer = setInterval(refresh, 1000)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      events.close()
      clearTimeout(restart)
      clearInterval(timer)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [demoText, scenario, reconnect])
  const projected = useMemo(
    () => (demo ? store : localizeSpace(store, localizeCaption)),
    [demo, store, localizeCaption],
  )
  return { data: view(projected, now), now, disconnected, chat }
}
