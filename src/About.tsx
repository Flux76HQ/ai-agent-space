import { useEffect, useState } from 'react'
import { ArrowLeft, X } from 'lucide-react'
import {
  mdiBookOpenPageVariantOutline,
  mdiBugOutline,
  mdiApps,
  mdiShareVariantOutline,
  mdiGithub,
  mdiCoffeeOutline,
} from '@mdi/js'
import { Mdi } from './Mdi'
import { request } from './request'
import { useLanguage } from './i18n'

type Build = {
  version: string
  channel: 'stable' | 'beta'
  commit: string | null
  components: Record<string, string>
}
const repository = 'https://github.com/Flux76HQ/ai-agent-space'
export function About({ back, close }: { back: () => void; close: () => void }) {
  const { t, language } = useLanguage()
  const ext = language === 'nl' ? '.nl.md' : '.md'
  const links = [
    [mdiBookOpenPageVariantOutline, t.supportDocs, `${repository}/blob/beta/README${ext}`],
    [mdiBugOutline, t.feedback, `${repository}/issues/new`],
    [mdiGithub, t.sourceCode, repository],
    [mdiApps, t.moreApps, 'https://flux76.app'],
    [mdiCoffeeOutline, t.coffee, 'https://buymeacoffee.com/flux76'],
  ] as const
  const [info, setInfo] = useState<Build>()
  const [message, report] = useState<'' | 'aboutLoadError' | 'copied' | 'shareFailed'>('')
  useEffect(() => {
    void request<Build>('/api/version')
      .then(setInfo)
      .catch(() => report('aboutLoadError'))
  }, [])
  async function share() {
    try {
      if (navigator.share) await navigator.share({ title: t.title, url: repository })
      else {
        await navigator.clipboard.writeText(repository)
        report('copied')
      }
    } catch (e) {
      if (!(e instanceof DOMException && e.name === 'AbortError')) report('shareFailed')
    }
  }
  return (
    <div className="about-page">
      <div className="row editor-head">
        <button className="icon" aria-label={t.back} onClick={back}>
          <ArrowLeft />
        </button>
        <h2 className="grow">{t.about}</h2>
        <button className="icon" aria-label={t.close} onClick={close}>
          <X />
        </button>
      </div>
      <section className="about-brand">
        <img alt="" src="/icon-192.png" width="82" height="82" />
        <h1>{t.title}</h1>
        <p>{t.brandLine}</p>
        {info && (
          <p>
            {t.version} {info.version} <span className="demo">{t[info.channel]}</span>
            {info.commit && (
              <a href={`${repository}/commit/${info.commit}`} target="_blank" rel="noreferrer">
                {t.commit} {info.commit.slice(0, 8)}
              </a>
            )}
          </p>
        )}
        <small>{t.developed}</small>
      </section>
      {message && <p role="status">{t[message]}</p>}
      <details>
        <summary>{t.releaseNotes}</summary>
        <p>{t.releaseText}</p>
      </details>
      {links.map(([icon, label, url]) => (
        <a key={url} className="row" href={url} rel="noreferrer" target="_blank">
          <Mdi path={icon} />
          {label}
        </a>
      ))}
      <button className="row" onClick={() => void share()}>
        <Mdi path={mdiShareVariantOutline} />
        {t.shareApp}
      </button>
      <details>
        <summary>{t.privacy}</summary>
        <p>{t.privacyInfo}</p>
      </details>
      {info && (
        <details>
          <summary>{t.tech}</summary>
          {Object.entries(info.components).map(([name, version]) => (
            <div key={name} className="line">
              <strong>{name}</strong>
              <small>
                {version} ·{' '}
                {name === 'SQLite'
                  ? t.publicDomain
                  : name === 'Web Push'
                    ? 'MPL-2.0'
                    : name === 'Material Design Icons'
                      ? 'Apache-2.0'
                      : 'MIT'}
              </small>
            </div>
          ))}
          <a href={`${repository}/blob/beta/CREDITS${ext}`} target="_blank" rel="noreferrer">
            {t.credits}
          </a>
        </details>
      )}
      <a className="maker" href="https://flux76.com" target="_blank" rel="noreferrer">
        <img
          alt="Flux76"
          src={`/flux76-${document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light'}.png`}
        />
        <small>{t.madeBy(new Date().getFullYear())}</small>
      </a>
    </div>
  )
}
