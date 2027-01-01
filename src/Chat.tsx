import {
  memo,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
  type ReactNode,
  type Ref,
} from 'react'
import { ShieldCheck, Send, X } from 'lucide-react'
import { mdiChatOutline, mdiPaperclip, mdiDownload } from '@mdi/js'
import { fileCount, fileLimit, fileTypes, mediaType, type Attachment } from './files'
import { Mdi } from './Mdi'
import { request, sessionHeaders, sessionUrl } from './request'
import { useLanguage } from './i18n'
import type { Messages } from './nl'
import type { Session } from './Account'

type Message = {
  id: string
  seq: number
  at: number
  text: string
  status: keyof Messages['chatStatus']
  reply?: string
  unread: boolean
  files: Attachment[]
  replyFiles: Attachment[]
}
type History = { online: boolean; fileSupport: boolean; more: boolean; messages: Message[] }
const redaction = /^@space:redacted$/gm
const route = '/api/v1/chat'
const accept = Array.from(fileTypes.keys(), (ext) => '.' + ext).join(',')
const sizeLabel = (bytes: number, locale: string) =>
  `${Math.ceil(bytes / 1024).toLocaleString(locale)} kB`

function chatTarget(value: string, links: Session['wiki']) {
  const url = URL.parse(value, location.origin)
  if (!url || url.username || url.password || !['https:', 'http:'].includes(url.protocol)) return
  if (url.origin === location.origin && url.pathname === '/' && url.hash.startsWith('#wiki/'))
    return url.hash
  const wikiJs = url.origin === links?.origin
  let path: string | undefined
  if (wikiJs) path = url.pathname.match(/^\/(?:(?:nl|en)\/)?agent-wiki\/(.+)$/)?.[1]
  else if (links && url.origin === 'https://github.com') {
    const match = url.pathname.match(/^\/([^/]+\/[^/]+)\/blob\/[^/]+\/agent-wiki\/(.+)$/i)
    if (match && match[1].toLowerCase() === links.repository.toLowerCase()) path = match[2]
  } else if (url.origin === location.origin)
    path = url.pathname.match(/^\/agent-wiki\/(.+)$/)?.[1] ?? url.pathname.slice(1)
  if (path && wikiJs && !path.split('/').at(-1)?.includes('.')) path += '.md'
  if (path?.endsWith('.md')) return `#wiki/${path}${url.hash}`
  if (/^https?:\/\//i.test(value)) return url.href
}

const ChatText = memo(function ChatText({
  text,
  wikiLinks,
}: {
  text: string
  wikiLinks: Session['wiki']
}) {
  const parts: ReactNode[] = []
  const links =
    /\[([^\]\n]+)\]\(([^()\s]+)\)|(?:\bhttps?:\/\/|\/?#wiki\/|\bagent-wiki\/)[^\s<>"'`]+/gi
  let offset = 0
  for (const match of text.matchAll(links)) {
    const raw = match[2] ?? match[0].replace(/[),.!?:;\]]+$/, '')
    const href = chatTarget(raw, wikiLinks)
    if (!href) continue
    const wiki = href.startsWith('#wiki/')
    parts.push(
      text.slice(offset, match.index),
      <a
        key={match.index}
        href={href}
        target={wiki ? undefined : '_blank'}
        rel={wiki ? undefined : 'noopener noreferrer'}
        onClick={wiki ? (event) => event.currentTarget.closest('dialog')?.close() : undefined}
      >
        {match[1] ?? raw}
      </a>,
    )
    offset = match.index + (match[2] ? match[0].length : raw.length)
  }
  return (
    <p>
      {parts}
      {text.slice(offset)}
    </p>
  )
})

function FileLinks({ items }: { items: Attachment[] }) {
  const { locale } = useLanguage()
  return items.map(({ id, name, type, size }) => {
    const url = sessionUrl(`${route}/files/${id}`)
    return (
      <a className="chat-file" href={url} download={name} key={id}>
        {type.startsWith('image/') && <img src={url} alt="" loading="lazy" />}
        <span className="row">
          <Mdi path={mdiDownload} size={16} />
          {name} · {sizeLabel(size, locale)}
        </span>
      </a>
    )
  })
}
function encode(file: File) {
  return new Promise<{ name: string; data: string }>((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(reader.error)
    reader.onload = () => resolve({ name: file.name, data: String(reader.result).split(',')[1] })
    reader.readAsDataURL(file)
  })
}

export type ChatHandle = { prepare: (text: string) => boolean }

export function Chat({
  unread,
  revision,
  wikiLinks,
  ref,
}: {
  unread: number
  revision: number
  wikiLinks: Session['wiki']
  ref?: Ref<ChatHandle>
}) {
  const { t, locale, time, date } = useLanguage()
  const dialog = useRef<HTMLDialogElement>(null)
  const composer = useRef<HTMLTextAreaElement>(null)
  const picker = useRef<HTMLInputElement>(null)
  const [uploads, attach] = useState<File[]>([])
  const [dragging, drag] = useState(false)
  const [fileError, fileWarning] = useState<
    '' | 'chatFilesUpdate' | 'fileLimit' | 'fileFormat' | 'fileProxy'
  >('')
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
  const draftBusy = !!(draft || uploads.length || sending || uncertain)
  function prepare(text: string) {
    if (draftBusy) return false
    setBefore([])
    write(text)
    fileWarning('')
    if (!dialog.current?.open) {
      show(true)
      dialog.current?.showModal()
    }
    requestAnimationFrame(() => {
      composer.current?.focus()
      composer.current?.setSelectionRange(0, 0)
    })
    return true
  }
  useImperativeHandle(ref, () => ({ prepare }))
  const canSend =
    !!history?.online &&
    (!uploads.length || history.fileSupport) &&
    (!!draft.trim() || uploads.length > 0) &&
    !sending &&
    !full &&
    !error
  function add(items: FileList) {
    if (sending || !items.length) return
    const next = [...uploads, ...Array.from(items)]
    if (!history?.fileSupport) return fileWarning('chatFilesUpdate')
    if (next.length > fileCount || next.reduce((sum, file) => sum + file.size, 0) > fileLimit)
      return fileWarning('fileLimit')
    if (next.some((file) => !mediaType(file.name) || !file.size)) return fileWarning('fileFormat')
    fileWarning('')
    pending(undefined)
    attach(next)
  }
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
          attach([])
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
  }, [last?.id, last?.reply, last?.status, open, history?.messages.find((m) => m.unread)?.id])

  async function submit() {
    const text = draft.trim()
    if (!canSend || older) return
    const id = uncertain ?? crypto.randomUUID()
    send(true)
    composer.current?.focus()
    try {
      const files = uploads.length ? await Promise.all(uploads.map(encode)) : undefined
      const response = await fetch(route, {
        method: 'POST',
        headers: { ...sessionHeaders(), 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, text, files }),
      })
      if (!response.ok) {
        if (response.status === 413) return fileWarning('fileProxy')
        if (response.status === 400 && files) return fileWarning('fileFormat')
        if (response.status === 409 && files) return fileWarning('chatFilesUpdate')
        throw Error(`HTTP ${response.status}`)
      }
      write((value) => (value.trim() === text ? '' : value))
      pending(undefined)
      fileWarning('')
      attach([])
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
        className={`settings chat${dragging ? ' dragging' : ''}`}
        onDragOver={(event) => {
          if (event.dataTransfer.types.includes('Files')) {
            event.preventDefault()
            event.dataTransfer.dropEffect = 'copy'
            drag(true)
          }
        }}
        onDragLeave={(event) => {
          if (!(
            event.relatedTarget instanceof Node && event.currentTarget.contains(event.relatedTarget)
          ))
            drag(false)
        }}
        onDrop={(event) => {
          if (!event.dataTransfer.types.includes('Files')) return
          event.preventDefault()
          drag(false)
          if (older) setBefore([])
          add(event.dataTransfer.files)
          composer.current?.focus()
        }}
        onPaste={(event) => {
          if (event.clipboardData.files.length) {
            event.preventDefault()
            if (older) setBefore([])
            add(event.clipboardData.files)
          }
        }}
        onKeyDown={(e) => e.stopPropagation()}
        onClose={() => {
          drag(false)
          show(false)
          setHistory(undefined)
          setBefore([])
        }}
      >
        {dragging && (
          <div className="drop-target" role="status">
            <Mdi path={mdiPaperclip} size={38} />
            {t.dropFiles}
          </div>
        )}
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
            <button onClick={() => setBefore([...before, history.messages[0].seq])}>
              {t.older}
            </button>
          )}
          {history?.messages.length === 0 && <p>{t.chatEmpty}</p>}
          {history?.messages.map((m) => {
            const reply = m.status === 'partial' ? m.reply?.replace(redaction, t.redacted) : m.reply
            const protectedReply = m.status === 'withheld' || reply !== m.reply
            return (
              <div key={m.id}>
                <div className="bubble mine">
                  <small>
                    {t.you} · {date.format(m.at)} · {time(m.at)}
                  </small>
                  {m.text && <ChatText text={m.text} wikiLinks={wikiLinks} />}
                  <FileLinks items={m.files} />
                </div>
                {(m.reply || m.replyFiles.length > 0) && (
                  <div className="bubble" data-unread={m.unread ? m.id : undefined}>
                    <strong>{t.henk}</strong>
                    {reply && <ChatText text={reply} wikiLinks={wikiLinks} />}
                    <FileLinks items={m.replyFiles} />
                  </div>
                )}
                {protectedReply ? (
                  <div className="chat-protected">
                    <p className="chat-state" role="status">
                      {m.status === 'withheld' ? t.chatStatus.withheld : t.chatRedacted}
                    </p>
                    <button
                      type="button"
                      className="row"
                      disabled={draftBusy}
                      onClick={() =>
                        prepare(
                          t.safeReplyPrompt(
                            `${date.format(m.at)} ${time(m.at)}`,
                            !older && last?.id === m.id,
                          ),
                        )
                      }
                    >
                      <ShieldCheck size={17} aria-hidden="true" />
                      {t.askSafeReply}
                    </button>
                    <small>{draftBusy ? t.safeReplyBusy : t.safeReplyHint}</small>
                  </div>
                ) : (
                  m.status !== 'answered' && (
                    <p className="chat-state" role="status">
                      {t.chatStatus[m.status]}
                    </p>
                  )
                )}
              </div>
            )
          })}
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
            {fileError && <p role="alert">{t[fileError]}</p>}
            <div className="file-tray">
              {uploads.map((f, i) => (
                <button
                  type="button"
                  key={i}
                  disabled={sending}
                  aria-label={`${t.removeFile} ${f.name}`}
                  onClick={() => {
                    attach(uploads.filter((_, j) => j !== i))
                    pending(undefined)
                    fileWarning('')
                  }}
                >
                  {f.name} · {sizeLabel(f.size, locale)} <X size={14} />
                </button>
              ))}
            </div>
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
            <div className="row">
              <input
                ref={picker}
                type="file"
                multiple
                hidden
                accept={accept}
                aria-label={t.attachFile}
                onChange={(event) => {
                  if (event.target.files?.length) add(event.target.files)
                  event.target.value = ''
                }}
              />
              <button
                type="button"
                className="icon"
                aria-label={t.attachFile}
                title={t.attachFile}
                disabled={sending || !history?.fileSupport}
                onClick={() => picker.current?.click()}
              >
                <Mdi path={mdiPaperclip} />
              </button>
              <small className="grow">
                {history && !history.fileSupport ? t.chatFilesUpdate : t.fileHint}
              </small>
              <button className="row" type="submit" disabled={!canSend}>
                <Send size={16} />
                {uncertain ? t.retry : t.send}
              </button>
            </div>
          </form>
        )}
        {error && <p role="alert">{t.chatError}</p>}
      </dialog>
    </>
  )
}
