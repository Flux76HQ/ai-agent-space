import { useEffect, useRef, useState } from 'react'
import { Send, X } from 'lucide-react'
import { mdiChatOutline } from '@mdi/js'
import { Mdi } from './Mdi'
import { request } from './request'
import { t } from './nl'
import { time } from './clock'
import { zone } from './events'

type Message = {
  id: string
  seq: number
  at: number
  text: string
  status: keyof typeof t.chatStatus
  reply?: string
  unread: boolean
}
type History = { online: boolean; more: boolean; messages: Message[] }
const route = '/api/v1/chat'
const date = new Intl.DateTimeFormat('nl-NL', { timeZone: zone, day: 'numeric', month: 'short' })

export function Chat({ unread, revision }: { unread: number; revision: number }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const composer = useRef<HTMLTextAreaElement>(null)
  const log = useRef<HTMLDivElement>(null)
  const [open, show] = useState(false)
  const [history, setHistory] = useState<History>()
  const [draft, write] = useState('')
  const [error, fail] = useState(false)
  const [sending, send] = useState(false)
  const [uncertain, pending] = useState<string>()
  const [refresh, reload] = useState(0)
  const [before, setBefore] = useState<number[]>([])
  const last = history?.messages.at(-1)
  const queued = history?.messages.filter((m) => m.status === 'queued').length ?? 0
  const full = queued >= 10
  const older = before.length > 0
  useEffect(() => {
    function enter() {
      if (location.hash !== '#chat') return
      window.history.replaceState(null, '', location.pathname + location.search)
      show(true)
      dialog.current?.showModal()
    }
    enter()
    window.addEventListener('hashchange', enter)
    return () => window.removeEventListener('hashchange', enter)
  }, [])
  useEffect(() => {
    if (!open || !history) return
    const logElement = log.current
    if (!logElement || !history.messages.some((m) => m.unread)) return
    const acknowledge = () => {
      if (document.visibilityState !== 'visible' || !dialog.current?.open) return
      const bounds = logElement.getBoundingClientRect()
      const ids = Array.from(logElement.querySelectorAll<HTMLElement>('[data-unread]'))
        .filter((el) => {
          const rect = el.getBoundingClientRect()
          return rect.top < bounds.bottom && rect.bottom > bounds.top
        })
        .map((el) => el.dataset.unread!)
      if (!ids.length) return
      void request(route + '/read', { ids }).catch(() => fail(true))
    }
    const frame = requestAnimationFrame(acknowledge)
    document.addEventListener('visibilitychange', acknowledge)
    logElement.addEventListener('scrollend', acknowledge)
    return () => {
      cancelAnimationFrame(frame)
      document.removeEventListener('visibilitychange', acknowledge)
      logElement.removeEventListener('scrollend', acknowledge)
    }
  }, [open, history])

  useEffect(() => {
    if (!open) return
    let active = true
    let timer: number
    async function read() {
      try {
        const next = await request<History>(route + (older ? `?before=${before.at(-1)}` : ''))
        if (!active) return
        setHistory(next)
        fail(false)
        if (next.messages.some((m) => m.id === uncertain)) {
          pending(undefined)
          write('')
        }
      } catch {
        if (!active) return
        setHistory(undefined)
        fail(true)
      }
      if (active) timer = window.setTimeout(read, 5000)
    }
    void read()
    return () => {
      active = false
      clearTimeout(timer)
    }
  }, [open, before, older, refresh, uncertain, revision])
  useEffect(() => {
    const firstUnread = log.current?.querySelector('[data-unread]')
    if (firstUnread) firstUnread.scrollIntoView({ block: 'nearest' })
    else if (log.current) log.current.scrollTop = log.current.scrollHeight
  }, [last?.id, last?.reply, open, history?.messages.find((m) => m.unread)?.id])

  async function submit() {
    const text = draft.trim()
    if (!text || sending || full || older || !history?.online || error) return
    const id = uncertain ?? crypto.randomUUID()
    send(true)
    composer.current?.focus()
    try {
      await request(route, { id, text })
      write((value) => (value.trim() === text ? '' : value))
      pending(undefined)
    } catch {
      // A retry of this draft must carry the same ID, even after a lost HTTP response.
      pending(id)
    } finally {
      send(false)
      reload((n) => n + 1)
    }
  }
  return (
    <>
      <button
        className="chat-open row"
        aria-label={unread ? t.chatUnread(unread) : t.chat}
        onClick={() => {
          show(true)
          dialog.current?.showModal()
        }}
      >
        <Mdi path={mdiChatOutline} size={18} />
        <span>{t.henk}</span>
        {unread > 0 && <b className="chat-count">{unread}</b>}
      </button>
      <dialog
        ref={dialog}
        aria-label={t.chat}
        className="settings chat"
        onKeyDown={(e) => e.stopPropagation()}
        onClose={() => {
          show(false)
          setHistory(undefined)
          setBefore([])
        }}
      >
        <div className="row">
          <h2 className="grow">
            <Mdi path={mdiChatOutline} />
            {t.chat}
          </h2>
          <button className="icon" aria-label={t.close} onClick={() => dialog.current?.close()}>
            <X />
          </button>
        </div>
        <small>{t.chatInfo}</small>
        <div className="chat-log" ref={log} tabIndex={0} aria-label={t.chatHistory}>
          {history?.more && (
            <button onClick={() => setBefore([...before, history.messages[0].seq])}>{t.older}</button>
          )}
          {history?.messages.length === 0 && <p>{t.chatEmpty}</p>}
          {history?.messages.map((m) => (
            <div key={m.id}>
              <div className="bubble mine">
                <small>
                  {t.you} · {date.format(m.at)} · {time(m.at)}
                </small>
                <p>{m.text}</p>
              </div>
              {m.reply && (
                <div className="bubble" data-unread={m.unread ? m.id : undefined}>
                  <strong>{t.henk}</strong>
                  <p>{m.reply}</p>
                </div>
              )}
              {m.status !== 'answered' && (
                <p className="chat-state" role="status">
                  {t.chatStatus[m.status]}
                </p>
              )}
            </div>
          ))}
        </div>
        {older ? (
          <div className="row">
            <button onClick={() => setBefore(before.slice(0, -1))}>{t.newer}</button>
            <button onClick={() => setBefore([])}>{t.latest}</button>
          </div>
        ) : (
          <form
            onSubmit={(event) => {
              event.preventDefault()
              void submit()
            }}
          >
            {history && !history.online && <p role="status">{t.chatOffline}</p>}
            {full && <p role="status">{t.queueFull}</p>}
            {uncertain && <p role="alert">{t.sendUnknown}</p>}
            <textarea
              ref={composer}
              aria-label={t.chatMessage}
              placeholder={t.chatMessage}
              maxLength={4000}
              value={draft}
              rows={3}
              readOnly={sending}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
                  event.preventDefault()
                  event.currentTarget.form?.requestSubmit()
                }
              }}
              onChange={(e) => {
                write(e.target.value)
                pending(undefined)
              }}
            />
            <button
              className="row"
              type="submit"
              disabled={!history?.online || !draft.trim() || sending || full || error}
            >
              <Send size={16} />
              {uncertain ? t.retry : t.send}
            </button>
          </form>
        )}
        {error && <p role="alert">{t.chatError}</p>}
      </dialog>
    </>
  )
}
