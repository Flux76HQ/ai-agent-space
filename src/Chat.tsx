import { useEffect, useRef, useState } from 'react'
import { MessageCircle, Send, X } from 'lucide-react'
import { request } from './Account'
import { t, time } from './nl'
import { zone } from './events'

type Message = {
  id: string
  seq: number
  at: number
  text: string
  status: keyof typeof t.chatStatus
  reply?: string
}
type History = { online: boolean; more: boolean; messages: Message[] }
const route = '/api/v1/chat'
const date = new Intl.DateTimeFormat('nl-NL', { timeZone: zone, day: 'numeric', month: 'short' })

export function Chat() {
  const dialog = useRef<HTMLDialogElement>(null)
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
  const busy = last?.status === 'queued' || last?.status === 'claimed'
  const older = before.length > 0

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
      if (active) timer = window.setTimeout(read, 3000)
    }
    void read()
    return () => {
      active = false
      clearTimeout(timer)
    }
  }, [open, before, older, refresh, uncertain])
  useEffect(() => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight
  }, [last?.id, last?.reply, open])

  async function submit() {
    const text = draft.trim()
    if (!text || sending || busy || older || !history?.online || error) return
    const id = uncertain ?? crypto.randomUUID()
    send(true)
    try {
      await request(route, { id, text })
      write('')
      pending(undefined)
      setHistory(undefined)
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
        aria-label={t.chat}
        onClick={() => {
          show(true)
          dialog.current?.showModal()
        }}
      >
        <MessageCircle size={18} />
        <span>{t.henk}</span>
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
            <MessageCircle />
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
                <div className="bubble">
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
            {history && !history.online && !busy && <p role="status">{t.chatOffline}</p>}
            {uncertain && <p role="alert">{t.sendUnknown}</p>}
            <textarea
              aria-label={t.chatMessage}
              placeholder={t.chatMessage}
              maxLength={4000}
              value={draft}
              rows={3}
              disabled={sending}
              onChange={(e) => {
                write(e.target.value)
                pending(undefined)
              }}
            />
            <button
              className="row"
              type="submit"
              disabled={!history?.online || !draft.trim() || sending || busy || error}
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
