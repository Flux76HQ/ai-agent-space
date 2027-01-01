import { useEffect, useState, type ReactNode } from 'react'
import { RefreshCw, X } from 'lucide-react'
import {
  mdiFingerprint,
  mdiKeyOutline,
  mdiShieldCheckOutline,
  mdiLockOutline,
  mdiLogout,
  mdiInformationOutline,
  mdiHanger,
  mdiFloorPlan,
} from '@mdi/js'
import { Mdi } from './Mdi'
import { AppOptions, clearDevice } from './Pwa'
import { installedMode, request } from './request'
import type {
  PublicKeyCredentialCreationOptionsJSON,
  PublicKeyCredentialRequestOptionsJSON,
} from '@simplewebauthn/browser'
import { LanguagePicker, useLanguage } from './i18n'
import { About } from './About'

export interface Session {
  build: string
  stage: 'setup' | 'enroll' | 'login' | 'owner'
  oidc: boolean
  passkey: boolean
  password: boolean
  linked?: boolean
  local?: boolean
  recent?: boolean
  demo?: boolean
  chat?: boolean
  wiki?: { repository: string; origin?: string }
  beta?: boolean
}
export function UpdateNotice() {
  const { t } = useLanguage()
  return (
    <div className="update-notice row" role="status">
      <RefreshCw size={18} aria-hidden="true" />
      <strong>{t.updateAvailable}</strong>
      <button onClick={() => location.reload()}>{t.refreshApp}</button>
    </div>
  )
}

export function hasUpdate(session: Session) {
  return !!session.build && session.build !== import.meta.env.VITE_SPACE_BUILD
}

export function Access({ children }: { children: (session: Session) => ReactNode }) {
  const { t } = useLanguage()
  const [status, set] = useState<Session>()
  const [failed, fail] = useState(false)
  useEffect(() => {
    let generation = 0
    const check = (opening = false) => {
      if (document.visibilityState === 'visible') {
        const current = ++generation
        const result =
          opening && installedMode()
            ? request<Session>('/auth/open', {})
            : request<Session>('/auth/status')
        void result
          .then((value) => {
            if (current !== generation) return
            set(value)
            fail(false)
          })
          .catch(() => {
            if (current === generation) fail(true)
          })
      }
    }
    const open = () => check(true)
    const refresh = () => check()
    const restore = (event: PageTransitionEvent) => {
      if (event.persisted) open()
    }
    open()
    window.addEventListener('pageshow', restore)
    window.addEventListener('online', refresh)
    window.addEventListener('space-stream-closed', refresh)
    document.addEventListener('visibilitychange', open)
    const timer = setInterval(refresh, 30000)
    return () => {
      generation++
      clearInterval(timer)
      window.removeEventListener('pageshow', restore)
      window.removeEventListener('online', refresh)
      window.removeEventListener('space-stream-closed', refresh)
      document.removeEventListener('visibilitychange', open)
    }
  }, [])
  if (failed)
    return (
      <div className="gate">
        <LanguagePicker />
        <button onClick={() => location.reload()}>
          {t.transport} {t.retry}
        </button>
      </div>
    )
  if (!status) return <div className="gate">{t.loading}</div>
  return status.stage === 'owner' ? (
    children(status)
  ) : (
    <>
      {hasUpdate(status) && <UpdateNotice />}
      <div className="gate">
        <Account session={status} />
      </div>
    </>
  )
}

export function Account({
  session,
  close,
  customize,
}: {
  session: Session
  close?: () => void
  customize?: (page: 'appearance' | 'seating') => void
}) {
  const { t } = useLanguage()
  const [step, set] = useState<'method' | 'password' | 'code' | 'about'>('method')
  const [error, fail] = useState(false),
    [busy, lock] = useState(false)
  const [qr, image] = useState(''),
    [secret, show] = useState('')
  const login = session.stage === 'login',
    settings = session.stage === 'owner',
    setup = session.stage === 'setup'
  const title = setup ? t.setup : login ? t.signIn : settings ? t.account : t.choose
  if (settings && step === 'about')
    return (
      <About
        back={() => set('method')}
        close={() => {
          set('method')
          close?.()
        }}
      />
    )
  const reload = () => location.reload()
  async function run(action: () => Promise<void>) {
    if (busy) return
    lock(true)
    fail(false)
    try {
      await action()
    } catch {
      fail(true)
      if (step === 'code') {
        set('password')
        image('')
        show('')
      }
    } finally {
      lock(false)
    }
  }
  async function passkey() {
    const sdk = await import('@simplewebauthn/browser')
    const response = login
      ? await sdk.startAuthentication({
          optionsJSON: await request<PublicKeyCredentialRequestOptionsJSON>('/auth/passkey', {}),
        })
      : await sdk.startRegistration({
          optionsJSON: await request<PublicKeyCredentialCreationOptionsJSON>('/auth/passkey', {}),
        })
    await request('/auth/passkey/verify', response)
    reload()
  }
  async function submit(form: FormData) {
    if (step === 'password') {
      const result = await request<{ uri?: string; secret?: string }>(
        '/auth/password',
        Object.fromEntries(form),
      )
      if (result.uri && result.secret) {
        const { toDataURL } = await import('qrcode')
        image(await toDataURL(result.uri, { width: 208 }))
        show(result.secret)
      }
      set('code')
      return
    }
    await request(setup ? '/auth/setup' : '/auth/confirm', Object.fromEntries(form))
    reload()
  }
  return (
    <div className="account card">
      <div className="row">
        <img className="logo" alt="" src="/icon.svg" />
        <h1 className="grow">{t.title}</h1>
        {close && (
          <button aria-label={t.close} className="icon" onClick={close}>
            <X />
          </button>
        )}
      </div>
      <h2>{title}</h2>
      {error && <p role="alert">{t.denied}</p>}
      <fieldset disabled={busy}>
        <LanguagePicker />
        {setup || step === 'password' || step === 'code' ? (
          <form
            key={step}
            onSubmit={(e) => {
              e.preventDefault()
              const form = new FormData(e.currentTarget)
              void run(() => submit(form))
            }}
          >
            {setup ? (
              <>
                <p>{t.setupHelp}</p>
                <label>
                  {t.setupKey}
                  <input type="password" autoComplete="off" name="key" required />
                </label>
              </>
            ) : step === 'password' ? (
              <>
                <label>
                  {t.username}
                  <input name="username" autoComplete="username" required maxLength={80} />
                </label>
                <label>
                  {t.password}
                  <input
                    type="password"
                    name="password"
                    minLength={12}
                    required
                    autoComplete={login ? 'current-password' : 'new-password'}
                    placeholder={t.passwordHelp}
                  />
                </label>
              </>
            ) : (
              <>
                {qr && (
                  <>
                    <p>{t.scan}</p>
                    <img src={qr} alt={t.scan} />
                    <code>{secret}</code>
                  </>
                )}
                <label>
                  {t.code}
                  <input
                    name="code"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    required
                    pattern="[0-9]{6}"
                  />
                </label>
              </>
            )}
            <button className="primary">{step === 'code' ? t.confirm : t.continue}</button>
            {!setup && (
              <button type="button" onClick={reload}>
                {t.cancel}
              </button>
            )}
          </form>
        ) : (
          <>
            {settings && customize && (
              <>
                <button onClick={() => customize('appearance')}>
                  <Mdi path={mdiHanger} />
                  {t.appearance}
                </button>
                <button onClick={() => customize('seating')}>
                  <Mdi path={mdiFloorPlan} />
                  {t.seating}
                </button>
              </>
            )}
            {settings && !session.recent ? (
              <p>{t.recent}</p>
            ) : (
              <>
                {session.oidc && (login || !session.linked) && (
                  <button
                    className="primary"
                    onClick={() =>
                      run(async () => {
                        const { url } = await request<{ url: string }>('/auth/oidc', {})
                        location.assign(url)
                      })
                    }
                  >
                    <Mdi path={mdiShieldCheckOutline} />
                    {settings ? t.addOidc : t.oidc}
                  </button>
                )}
                {(login ? session.passkey : !session.passkey) && (
                  <button onClick={() => run(passkey)}>
                    <Mdi path={mdiFingerprint} />
                    {settings ? t.addKey : t.passkey}
                  </button>
                )}
                {(login ? session.password : !session.local) && (
                  <button onClick={() => set('password')}>
                    <Mdi path={mdiKeyOutline} />
                    {settings ? t.addLocal : t.local}
                  </button>
                )}
                {settings && session.local && (
                  <>
                    <button
                      disabled={session.password && !session.passkey && !session.linked}
                      onClick={() =>
                        run(async () => {
                          await request('/auth/password-enabled', { enabled: !session.password })
                          reload()
                        })
                      }
                    >
                      <Mdi path={mdiLockOutline} />
                      {session.password ? t.disable : t.enable}
                    </button>
                    {!session.passkey && !session.linked && <small>{t.alternative}</small>}
                  </>
                )}
              </>
            )}
            {settings && (
              <>
                <AppOptions demo={!!session.demo} />
                <button
                  onClick={() =>
                    run(async () => {
                      await request('/auth/logout', {})
                      await clearDevice()
                      reload()
                    })
                  }
                >
                  <Mdi path={mdiLogout} />
                  {t.signOut}
                </button>
                <button onClick={() => set('about')}>
                  <Mdi path={mdiInformationOutline} />
                  {t.about}
                </button>
              </>
            )}
          </>
        )}
      </fieldset>
    </div>
  )
}
