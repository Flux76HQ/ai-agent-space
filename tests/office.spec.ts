import { test, expect } from '@playwright/test'
import { randomBytes } from 'node:crypto'
import { TOTP } from 'otpauth'
import { buildApp } from '../server/app'
import { config } from '../server/config'

const secret = () => randomBytes(32).toString('hex')
const cfg = config({
  DATA_PATH: '/srv/test',
  PUBLIC_ORIGIN: 'http://localhost:4198',
  SETUP_KEY: secret(),
  COLLECTOR_TOKEN: secret(),
  CHAT_BRIDGE_TOKEN: secret(),
  APP_KEY: secret(),
})
let app: Awaited<ReturnType<typeof buildApp>>
test.beforeEach(async ({ page }, info) => {
  const live = info.title.startsWith('live:')
  app = await buildApp({ ...cfg, OFFICE_MODE: live ? 'live' : 'demo' }, ':memory:')
  await app.listen({ host: '127.0.0.1', port: 4198 })
  if (live) return
  const post = async (path: string, data: object) => {
    const res = await page.request.post('/auth/' + path, {
      headers: { origin: cfg.PUBLIC_ORIGIN },
      data,
    })
    expect(res.status()).toBe(200)
    return res.json()
  }
  await post('setup', { key: cfg.SETUP_KEY })
  const enrollment = await post('password', { username: 'owner', password: secret() })
  await post('confirm', { code: new TOTP({ secret: enrollment.secret }).generate() })
})
test.afterEach(async () => {
  await app?.close()
})

test('loads a rendered office and follows the urgent agent by keyboard', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  await expect(page.getByText('DEMO')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Chat met Henk' })).toHaveCount(0)
  const canvas = page.locator('canvas')
  await expect(canvas).toBeVisible()
  const henk = page.getByRole('button', { name: /Bekijk Henk/ })
  await expect(henk).toBeVisible()
  const portraits = page.locator('.members .portrait')
  await expect(portraits).toHaveCount(7)
  const designs = await portraits.evaluateAll((icons) => icons.map((icon) => icon.innerHTML))
  expect(new Set(designs).size).toBe(designs.length)
  await expect.poll(() => henk.evaluate((e) => e.style.transform)).toContain('translate')
  const initial = await henk.boundingBox()
  await page.getByRole('button', { name: 'Draai rechts' }).click()
  await expect.poll(async () => (await henk.boundingBox())?.x).not.toEqual(initial?.x)
  const rotated = await henk.boundingBox()
  await page.keyboard.press('ArrowUp')
  await expect.poll(async () => (await henk.boundingBox())?.y).not.toEqual(rotated?.y)
  await page.getByRole('button', { name: /Mag de release/ }).press('Enter')
  const panel = page.getByRole('complementary', { name: 'Mila' })
  expect(await panel.locator('.portrait').innerHTML()).toBe(designs[1])
  await expect(panel.getByText('Releaseplanning nakijken', { exact: true })).toBeVisible()
  await expect(panel.getByText('Geplande taken')).toBeVisible()
  await expect(panel.getByText('Live activiteit')).toBeVisible()
  await expect(henk).toBeHidden()
  await page.keyboard.press('Escape')
  await expect(panel).toBeHidden()
  await expect(henk).toBeVisible()
  await page.getByLabel('Simulatie').selectOption('social')
  await expect(page.locator('.members').getByText('In overleg')).toHaveCount(4)
  await expect(page.locator('.members').getByText('Pauze')).toHaveCount(3)
  expect(await portraits.evaluateAll((icons) => icons.map((icon) => icon.innerHTML))).toEqual(designs)
  await henk.click()
  await expect(page.getByRole('complementary', { name: 'Henk' })).toBeVisible()
  expect(errors).toEqual([])
})

test('returns from the board after the old canvas releases WebGL', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  const office = page.getByRole('button', { name: 'Kantoor', exact: true })
  const canvas = page.locator('.stage canvas')
  const desk = page.getByRole('button', { name: /Bekijk Henk/ })
  await expect.poll(() => desk.evaluate((e) => e.style.transform)).toContain('translate')
  const original = await canvas.evaluateHandle((element) => element)
  await page.getByRole('button', { name: 'Takenbord' }).click()
  await expect(page.getByRole('heading', { name: 'Takenbord' })).toBeVisible()
  await expect(canvas).toHaveCount(0)
  await original.evaluate((element) => element.dispatchEvent(new Event('webglcontextlost')))
  await original.dispose()
  await expect(office).toBeEnabled()
  await office.click()
  await expect.poll(() => desk.evaluate((e) => e.style.transform)).toContain('translate')
  await canvas.dispatchEvent('webglcontextlost')
  await expect(page.getByText(/3D is niet beschikbaar/)).toBeVisible()
})

test('supports outages and a changing roster without WebGL', async ({ page }) => {
  await page.addInitScript(() =>
    Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', { value: () => null }),
  )
  await page.goto('/')
  await expect(page.getByText(/3D is niet beschikbaar/)).toBeVisible()
  await page.getByLabel('Simulatie').selectOption('busy')
  await expect(page.locator('.list button')).toHaveCount(12)
  await expect(page.locator('.request').first()).toContainText('Mila')
  await page.getByLabel('Simulatie').selectOption('outage')
  await expect(page.getByRole('alert')).toContainText('Verbinding met collector verloren')
  await expect(page.getByText('Offline', { exact: true })).toHaveCount(0)
  await expect(page.locator('.list button')).toHaveCount(7)
})

test('phone starts in the lightweight roster without downloading the office', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const downloads: string[] = []
  page.on('request', (r) => downloads.push(r.url()))
  await page.goto('/')
  await expect(page.getByRole('button', { name: 'Lijst' })).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('button', { name: /Finn/ }).click()
  await expect(page.getByText('Op bezoek:', { exact: false })).toBeVisible()
  const panel = page.getByRole('complementary', { name: 'Finn' })
  const close = panel.getByRole('button', { name: 'Sluiten' })
  const initial = await close.boundingBox()
  await panel.getByText('Geplande taken').scrollIntoViewIfNeeded()
  await expect(panel.getByText('Huidige taak')).not.toBeInViewport()
  await expect(close).toBeInViewport({ ratio: 1 })
  expect(await close.boundingBox()).toEqual(initial)
  await close.click()
  await expect(panel).toBeHidden()
  expect(downloads.some((url) => url.includes('/Office-'))).toBe(false)
  expect(downloads.every((url) => new URL(url).origin === cfg.PUBLIC_ORIGIN)).toBe(true)
})

test('filters the activity timeline and opens a read-only task from the board', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  await page.getByRole('button', { name: 'Takenbord' }).click()
  await page.getByRole('button', { name: /Inlogflow testen/ }).click()
  await expect(page.getByRole('complementary', { name: 'Noor' })).toContainText(
    'database niet bereikbaar',
  )
  await page.getByRole('button', { name: 'Sluiten' }).click()
  await page.getByRole('button', { name: 'Activiteit' }).click()
  await page.getByLabel('Alle statussen').selectOption('error')
  await expect(page.locator('.views button')).toHaveCount(1)
  await page.getByRole('button', { name: 'Planning' }).click()
  await expect(page.locator('.views')).toContainText('Mislukt')
})

test('shows a blocked task question without replacing the current task on mobile', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  await page.getByLabel('Simulatie').selectOption('attention')
  const question = page.getByRole('button', { name: /review zelf plaatsen/ })
  await expect(question).toContainText('Documentatie controleren')
  await question.click()
  const details = page.getByRole('complementary', { name: 'Finn' })
  await expect(details).toContainText('Zoekfunctie bouwen')
  await expect(details).toContainText('Terminal')
  await expect(details).toContainText('Openstaande taakvragen')
  await expect(details).toContainText('review zelf plaatsen')
})

test('live: passkey setup, logout and login, authenticated event stream and text-only content', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('WebAuthn.enable')
  await cdp.send('WebAuthn.addVirtualAuthenticator', {
    options: {
      protocol: 'ctap2',
      transport: 'internal',
      hasResidentKey: true,
      hasUserVerification: true,
      isUserVerified: true,
    },
  })
  await page.goto('/')
  await page.getByLabel('Installatiesleutel').fill(cfg.SETUP_KEY)
  await page.getByRole('button', { name: 'Verder' }).click()
  await page.getByRole('button', { name: 'Passkey' }).click()
  await expect(page.getByText('Nog geen agenten ontvangen')).toBeVisible()
  await page.getByRole('button', { name: 'Account' }).click()
  await page.getByRole('button', { name: 'Wachtwoord met MFA instellen' }).click()
  await page.getByLabel('Gebruikersnaam').fill('owner')
  await page.getByLabel('Wachtwoord', { exact: true }).fill(secret())
  await page.getByRole('button', { name: 'Verder' }).click()
  const token = await page.locator('code').innerText()
  await page.getByLabel('Zescijferige code').fill(new TOTP({ secret: token }).generate())
  await page.getByRole('button', { name: 'Bevestigen' }).click()
  await page.getByRole('button', { name: 'Account' }).click()
  await page.getByRole('button', { name: 'Wachtwoordlogin uitschakelen' }).click()
  await page.getByRole('button', { name: 'Account' }).click()
  await expect(page.getByRole('button', { name: 'Wachtwoordlogin inschakelen' })).toBeVisible()
  await page.getByRole('button', { name: 'Uitloggen' }).click()
  await expect(page.getByRole('heading', { name: 'Inloggen' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Wachtwoord met MFA' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Passkey' }).click()
  await expect(page.getByText('Nog geen agenten ontvangen')).toBeVisible()
  const envelope = { version: 1, mode: 'live', sourceId: 'office', observedAt: new Date().toISOString() }
  const sent = await page.request.post('/api/v1/events', {
    headers: { authorization: `Bearer ${cfg.COLLECTOR_TOKEN}` },
    data: [
      { ...envelope, eventId: 'h', sequence: 1, type: 'heartbeat', data: { observing: true } },
      {
        ...envelope,
        eventId: 'a',
        sequence: 2,
        type: 'agent.snapshot',
        agentId: 'dynamic',
        data: {
          name: '<b>New</b>',
          state: { kind: 'waiting', request: '@space:approval', urgency: 2, since: envelope.observedAt },
          sessions: [],
          jobs: [],
          visitors: [],
        },
      },
    ],
  })
  expect(sent.status()).toBe(204)
  await expect(page.locator('.list').getByText('<b>New</b>')).toBeVisible()
  await expect(page.locator('.request')).toContainText('Goedkeuring nodig')
  const meeting = await page.request.post('/api/v1/events', {
    headers: { authorization: `Bearer ${cfg.COLLECTOR_TOKEN}` },
    data: [
      {
        ...envelope,
        eventId: 'meeting',
        sequence: 3,
        type: 'agent.snapshot',
        agentId: 'dynamic',
        data: {
          name: '<b>New</b>',
          state: { kind: 'meeting' },
          task: '@space:discussion',
          notices: [
            { kind: 'question', label: '@space:discord-question', since: envelope.observedAt },
            {
              kind: 'input',
              label: '@space:approval',
              since: new Date(Date.now() - 120000).toISOString(),
            },
          ],
          sessions: [],
          jobs: [],
          visitors: [],
        },
      },
    ],
  })
  expect(meeting.status()).toBe(204)
  await expect(page.locator('.list button')).toContainText('In overleg')
  await expect(page.locator('.list button')).toContainText('Groepsgesprek')
  await expect(page.locator('.request')).toHaveCount(0)
  await expect(page.locator('.attention h2 .count')).toHaveText('0')
  await expect(page.getByRole('heading', { name: /Mogelijke vragen/ })).toBeVisible()
  await expect(page.getByRole('heading', { name: /Niet meer bevestigd/ })).toBeVisible()
  await page.getByRole('button', { name: /Vraag in Discord/ }).click()
  await expect(page.getByText(/Het antwoord eindigde op een vraagteken/)).toBeVisible()
  await expect(page.getByText('DEMO')).toHaveCount(0)
  await page.keyboard.press('Escape')
  const relay = (data: object) =>
    page.request.post('/api/v1/chat/bridge', {
      data,
      headers: { authorization: `Bearer ${cfg.CHAT_BRIDGE_TOKEN}` },
    })
  await relay({ poll: true })
  await page.getByRole('button', { name: 'Chat met Henk' }).click()
  const chat = page.getByRole('dialog', { name: 'Chat met Henk' })
  await chat.getByRole('textbox').fill('Is de review klaar?')
  await chat.getByRole('button', { name: 'Versturen' }).click()
  await expect(chat.getByText('Wacht op ophalen…')).toBeVisible()
  const job = await (await relay({ poll: true })).json()
  expect(job.text).toBe('Is de review klaar?')
  expect((await relay({ id: job.id, status: 'answered', text: '<b>Nog niet</b>' })).ok()).toBe(true)
  await expect(chat.getByText('<b>Nog niet</b>')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(chat).not.toBeVisible()
  await page.reload()
  await page.getByRole('button', { name: 'Chat met Henk' }).click()
  await expect(chat.getByText('<b>Nog niet</b>')).toBeVisible()
})
