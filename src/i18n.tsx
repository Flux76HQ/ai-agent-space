import {
  createContext,
  useContext,
  useEffect,
  useLayoutEffect,
  useState,
  type ReactNode,
} from 'react'
import {
  captionTranslator,
  languageCache,
  languagePath,
  messages,
  preference,
  resolveLanguage,
  type Language,
  type Preference,
} from './language'
import { zone, type Activity, type Agent, type State } from './events'

const storageKey = 'space-language'
function readPreference() {
  try {
    return preference(localStorage.getItem(storageKey))
  } catch {
    console.warn(messages[resolveLanguage('auto', navigator.languages)].languageStorage)
    return 'auto'
  }
}

function translations(language: Language) {
  const t = messages[language]
  const locale = language === 'nl' ? 'nl-NL' : 'en-GB'
  const clock = new Intl.DateTimeFormat(locale, {
    timeZone: zone,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  })
  const stamp = new Intl.DateTimeFormat(locale, {
    timeZone: zone,
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  })
  const date = new Intl.DateTimeFormat(locale, { timeZone: zone, day: 'numeric', month: 'short' })
  const time = (at: number | string) => clock.format(new Date(at))
  const describe = (state: State) =>
    state.kind === 'tool' ? t.tools[state.tool] : t.state[state.kind]
  function activityText(item: Activity, agents: Agent[]) {
    const { state, task, sessionTitle, sessionId } = item
    const detail =
      state.kind === 'waiting'
        ? state.request
        : state.kind === 'error'
          ? state.reason
          : state.kind === 'handoff'
            ? t.handoff(agents.find((a) => a.id === state.target)?.name ?? t.unavailable)
            : state.kind === 'tool'
              ? state.command
              : undefined
    const session = sessionTitle ?? (sessionId ? t.sessionRef(sessionId) : undefined)
    return [...new Set([task, detail, session].filter(Boolean))].join(' · ')
  }
  return {
    language,
    locale,
    t,
    time,
    stamp,
    date,
    describe,
    activityText,
    tools: { ...t.tools, ...t.taskTool },
    localizeCaption: captionTranslator(t),
  }
}

const locales = { en: translations('en'), nl: translations('nl') }
const Locale = createContext(locales.en)
const Selection = createContext<{
  choice: Preference
  change: (next: Preference) => void
  failed: boolean
} | null>(null)
export const useLanguage = () => useContext(Locale)

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [choice, setChoice] = useState<Preference>(readPreference)
  const [languages, setLanguages] = useState(() => navigator.languages)
  const [failed, fail] = useState(false)
  const language = resolveLanguage(choice, languages)
  useLayoutEffect(() => {
    document.documentElement.lang = language
  }, [language])
  useEffect(() => {
    const update = () => setLanguages(navigator.languages)
    const sync = (e: StorageEvent) => {
      if (e.key === storageKey || e.key === null) setChoice(readPreference())
    }
    window.addEventListener('languagechange', update)
    window.addEventListener('storage', sync)
    return () => {
      window.removeEventListener('languagechange', update)
      window.removeEventListener('storage', sync)
    }
  }, [])
  useEffect(() => {
    if (!('caches' in window) || !import.meta.env.PROD) return
    let active = true
    void caches
      .open(languageCache)
      .then((cache) => {
        if (active) return cache.put(languagePath, new Response(choice))
      })
      .catch(() => console.warn(messages[language].languageStorage))
    return () => {
      active = false
    }
  }, [choice, language])
  function change(next: Preference) {
    setChoice(next)
    try {
      if (next === 'auto') localStorage.removeItem(storageKey)
      else localStorage.setItem(storageKey, next)
      fail(false)
    } catch {
      fail(true)
    }
  }
  return (
    <Locale.Provider value={locales[language]}>
      <Selection.Provider value={{ choice, change, failed }}>{children}</Selection.Provider>
    </Locale.Provider>
  )
}

export function LanguagePicker() {
  const { t } = useLanguage()
  const selection = useContext(Selection)
  if (!selection) throw Error('LanguagePicker requires a LanguageProvider')
  return (
    <label className="language-picker">
      <span>{t.language}</span>
      <select
        aria-label={t.language}
        value={selection.choice}
        onChange={(e) => selection.change(preference(e.target.value))}
      >
        <option value="auto">{t.browserLanguage}</option>
        <option value="nl" lang="nl">
          Nederlands
        </option>
        <option value="en" lang="en">
          English
        </option>
      </select>
      {selection.failed && <small role="alert">{t.languageStorage}</small>}
    </label>
  )
}
