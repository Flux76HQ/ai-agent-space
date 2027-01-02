import { test, expect, type Locator } from '@playwright/test'
import { randomBytes, randomUUID } from 'node:crypto'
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
  const live = ['live:', 'wiki:', 'planning:', 'chat:', 'sessions:'].some((prefix) =>
    info.title.startsWith(prefix),
  )
  const wiki = info.title.startsWith('wiki:')
    ? {
        WIKI_GITHUB_TOKEN: secret(),
        WIKI_GITHUB_REPOSITORY: 'example/guide',
        WIKI_JS_ORIGIN: 'https://wiki.example.org',
      }
    : {}
  app = await buildApp({ ...cfg, ...wiki, OFFICE_MODE: live ? 'live' : 'demo' }, ':memory:')
  await app.listen({ host: '127.0.0.1', port: 4198 })
  if (info.title.startsWith('live:')) return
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

// Software WebGL can spend several seconds compiling the first frame after each mount.
const projected = (label: Locator) =>
  expect(label).toHaveAttribute('style', /translate\(/, { timeout: 45000 })

test.describe('English browser', () => {
  test.use({ locale: 'en-GB', viewport: { width: 390, height: 844 } })

  test('live: prioritises passkeys and keeps both configured alternatives on a small screen', async ({
    page,
  }) => {
    const status = await (await page.request.get('/auth/status')).json()
    await page.route('**/auth/status', (route) =>
      route.fulfill({
        json: { ...status, stage: 'login', passkey: true, password: true, oidc: true },
      }),
    )
    await page.emulateMedia({ colorScheme: 'dark' })
    await page.goto('/')
    await expect(page.locator('.welcome button').first()).toHaveText('Sign in with passkey')
    await expect(page.getByRole('button', { name: 'Sign in with Authentik' })).toBeInViewport()
    await page.getByRole('button', { name: 'Password with MFA' }).click()
    await expect(page.getByLabel('Username')).toBeVisible()
    await expect(page.locator('.workspace')).toHaveCount(0)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  })

  test('live: changes the setup language without discarding form data and remembers the override', async ({
    page,
    context,
  }) => {
    await page.goto('/')
    await expect(page.locator('html')).toHaveAttribute('lang', 'en')
    await page.getByLabel('Setup key').fill('not-a-credential')
    await page.getByLabel('Language', { exact: true }).selectOption('nl')
    await expect(page.getByLabel('Installatiesleutel')).toHaveValue('not-a-credential')
    await page.reload()
    await expect(page.locator('html')).toHaveAttribute('lang', 'nl')
    await expect(page.getByLabel('Taal', { exact: true })).toHaveValue('nl')
    await page.getByLabel('Taal', { exact: true }).selectOption('auto')
    await expect(page.getByLabel('Setup key')).toBeVisible()
    await page.reload()
    await expect(page.getByRole('heading', { name: 'Set up the first owner' })).toBeVisible()
    await page.getByLabel('Language', { exact: true }).selectOption('nl')
    await expect
      .poll(() =>
        page.evaluate(async () => {
          if (!navigator.serviceWorker.controller) return null
          return (await caches.match('/.space-language'))?.text()
        }),
      )
      .toBe('nl')
    await context.setOffline(true)
    try {
      await page.reload()
      await expect(page.getByText(/Geen verbinding/)).toBeVisible()
    } finally {
      await context.setOffline(false)
    }
  })

  test('translates demo tasks, office settings and the mobile roster in place', async ({
    page,
  }) => {
    await page.addInitScript(() =>
      Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', { value: () => null }),
    )
    await page.clock.setFixedTime(new Date())
    await page.goto('/')
    await expect(page.getByText('3D is unavailable. Showing the list instead.')).toBeVisible()
    const agent = page.locator('.agent-summary').filter({ hasText: 'Finn' })
    await expect(agent).toContainText('Developer')
    await expect(agent).toContainText('Build search')
    await expect(agent).toContainText('9,846')
    await page.getByRole('button', { name: 'Account', exact: true }).click()
    await page.getByRole('button', { name: 'Office layout' }).click()
    await page.getByRole('button', { name: 'Project tables' }).click()
    await page.getByLabel('New project name').fill('Mijn team')
    await page.getByRole('button', { name: 'Add table' }).click()
    await page.getByLabel('Table size').selectOption('12')
    await page.getByRole('checkbox', { name: /Finn/ }).check()
    await page.getByRole('button', { name: 'Save', exact: true }).click()
    await expect(page.getByText('Saved', { exact: true })).toBeVisible()
    await page.keyboard.press('Escape')
    await page.getByRole('button', { name: 'Account', exact: true }).click()
    await page.getByLabel('Language', { exact: true }).selectOption('nl')
    await page.keyboard.press('Escape')
    await expect(agent).toContainText('Ontwikkelaar · Mijn team')
    await expect(agent).toContainText('9.846')
    await expect(page.getByRole('navigation', { name: 'Hoofdnavigatie' })).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  })
})

test('office meters remember the period and visibility and never show stale percentages', async ({
  page,
}) => {
  test.setTimeout(120000)
  await page.clock.setFixedTime(new Date())
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  const meter = page.getByRole('region', { name: 'Abonnementen · verbruikt' })
  const toggle = page.getByRole('button', { name: 'Abonnementsmeters', exact: true })
  const week = meter.getByRole('button', { name: 'Week', exact: true })
  await expect(meter.locator('b')).toHaveText(['42%', '28%'])
  await week.press('Enter')
  await expect(meter.locator('b')).toHaveText(['68%', '51,5%'])
  await toggle.press('Space')
  await expect(meter).toBeHidden()
  await page.reload()
  await expect(toggle).toHaveAttribute('aria-pressed', 'false')
  await expect(meter).toBeHidden()
  await toggle.click()
  await expect(week).toHaveAttribute('aria-pressed', 'true')
  await expect(meter.locator('b')).toHaveText(['68%', '51,5%'])
  await page.getByLabel('Simulatie').selectOption('stale')
  await expect(meter.locator('b')).toHaveText(['—', '—'])
  await expect(meter).toContainText('Verouderd')
  await meter.getByRole('button', { name: /Claude/ }).click()
  await expect(page.getByRole('heading', { name: 'Verbruik', exact: true })).toBeVisible()
  await expect(meter).toBeHidden()
})

test('shows usage by agent and current project separately from account limits', async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date())
  await page.addInitScript(() =>
    Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', { value: () => null }),
  )
  const projects = [{ id: randomUUID(), name: 'Atlas', members: ['p0', 'p1'] }]
  const settings = await page.request.post('/api/v1/wardrobe', {
    headers: { origin: cfg.PUBLIC_ORIGIN },
    data: { revision: 0, data: { roles: [], members: [], projects } },
  })
  expect(settings.status()).toBe(200)
  await page.goto('/')
  const click = (name: string) => page.getByRole('button', { name, exact: true }).click()
  await click('Verbruik')
  await expect(page.getByText('DEMO', { exact: true })).toBeVisible()
  const summary = page.locator('.usage-numbers strong')
  await expect(summary).toHaveText(['73.983', '20.415', '31.707', '21.861'])
  const week = page.getByRole('progressbar', { name: 'GPT · Week' })
  await expect(week).toHaveAttribute('value', '51.5')
  await page.setViewportSize({ width: 1180, height: 844 })
  expect(await page.locator('header').evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true)
  const rows = page.locator('.usage-ledger tbody tr')
  await expect(rows).toHaveCount(7)
  await page.locator('.usage-ledger').getByRole('button', { name: 'Mila' }).click()
  await expect(page.getByRole('complementary', { name: 'Mila' })).toBeVisible()
  await page.keyboard.press('Escape')
  await click('Per project')
  await expect(rows).toHaveCount(2)
  await expect(rows.filter({ hasText: 'Atlas' }).locator('td').last()).toHaveText('17.523', {
    useInnerText: true,
  })
  await expect(rows.filter({ hasText: 'Zonder project' }).locator('td').last()).toHaveText(
    '56.460',
    { useInnerText: true },
  )
  await click('7 dagen')
  await expect(summary.first()).toHaveText('369.915')
  await expect(week).toHaveAttribute('value', '51.5')
  await page.setViewportSize({ width: 390, height: 844 })
  await click('Account')
  await page.getByLabel('Taal', { exact: true }).selectOption('en')
  await page.keyboard.press('Escape')
  await expect(page.getByRole('button', { name: 'By project' })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  await expect(summary.first()).toHaveText('369,915')
  expect(await page.locator('.usage').evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true)
  await page.getByLabel('Simulation').selectOption('stale')
  await expect(page.locator('.usage')).toContainText('The usage report is stale')
  await expect(summary).toHaveCount(0)
})

test('reads a reported result, expands its steps and switches tasks without carrying the result over', async ({
  page,
  context,
}) => {
  await page.addInitScript(() =>
    Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', { value: () => null }),
  )
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await page.goto('/')
  await page.getByRole('button', { name: 'Takenbord' }).click()
  const card = page.getByRole('button', { name: /Toegang controleren/ })
  await card.press('Enter')
  const task = page.getByRole('dialog', { name: 'Taakdetails' })
  const result = task.locator('.task-result p')
  await expect(result).toContainText('Inloggen werkt')
  await task.getByRole('button', { name: 'Kopiëren' }).click()
  await expect(task.getByText('Gekopieerd')).toBeVisible()
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(await result.textContent())
  await expect(task.getByText('npm test')).toBeHidden()
  await task.getByRole('button', { name: 'Alles uitklappen' }).press('Enter')
  await expect(task.getByText('npm test')).toBeVisible()
  await task.getByRole('button', { name: /Tooloproep beëindigd/ }).press('Space')
  await expect(task.getByText('npm test')).toBeHidden()
  await page.getByRole('searchbox', { name: 'Zoek een taak' }).fill('inlog')
  await expect(page.locator('.task-picker button')).toHaveCount(1)
  await page.getByRole('button', { name: /Inlogflow testen/ }).click()
  await expect(task.locator('.task-result')).toHaveCount(0)
  await expect(task.getByRole('heading', { name: 'Inlogflow testen' })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(card).toBeFocused()
})

test('groups the list by role and combines board role and agent filters with total work time', async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date())
  await page.goto('/')
  await page.getByRole('button', { name: 'Lijst', exact: true }).click()
  const grouping = page.getByRole('switch', { name: 'Groeperen op rol' })
  await expect(grouping).not.toBeChecked()
  await grouping.press('Space')
  await expect(grouping).toBeChecked()
  const developers = page.getByRole('region', { name: 'Ontwikkelaar', exact: true })
  const role = developers.getByRole('button', { name: 'Ontwikkelaar 2' })
  await expect(role).toHaveAttribute('aria-expanded', 'false')
  await expect(page.locator('.list .agent-summary')).toHaveCount(0)
  await role.press('Enter')
  await expect(developers.locator('.agent-summary')).toHaveCount(2)
  await expect(developers.locator('.agent-usage').first()).toContainText('Model: Gemini 2.5 Pro')
  await expect(developers.locator('.agent-usage').first()).toContainText('9.846')
  await expect(developers.locator('.agent-usage').first()).toContainText('Sessie vanaf')
  await page.setViewportSize({ width: 390, height: 844 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  )
  await expect(developers.locator('.agent-usage').first()).toBeVisible()
  const reviewers = page.getByRole('button', { name: 'Reviewer 1', exact: true })
  await reviewers.click()
  await expect(page.locator('.list .agent-summary')).toHaveCount(3)
  await developers.locator('.agent-summary').first().click()
  await expect(developers.locator('.agent-info')).toBeVisible()
  await role.click()
  await expect(developers.locator('.agent-info')).toHaveCount(0)
  await expect(reviewers).toHaveAttribute('aria-expanded', 'true')
  await expect(page.locator('.list .agent-summary')).toHaveCount(1)
  await page.setViewportSize({ width: 1440, height: 900 })
  await grouping.click()
  await expect(page.locator('.list #team-members h3')).toHaveCount(0)
  await expect(page.locator('.list .agent-summary')).toHaveCount(7)
  await grouping.click()
  await expect(page.locator('.list .agent-summary')).toHaveCount(0)
  await page.getByRole('button', { name: 'Takenbord', exact: true }).click()
  await page.getByLabel('Groep/rol').selectOption('Ontwikkelaar')
  const cards = page.locator('.columns button.card')
  await expect(cards).toHaveCount(2)
  const search = cards.filter({ hasText: 'Zoekfunctie bouwen' })
  await expect(search).toContainText('Totale werktijd: 01:09')
  await search.click()
  await expect(page.getByRole('dialog', { name: 'Taakdetails' })).toContainText('01:09')
  await page.keyboard.press('Escape')
  await page.getByLabel('agenten', { exact: true }).selectOption('p4')
  await expect(cards).toHaveCount(1)
  await expect(cards).toContainText('Foto’s indexeren')
  await page.getByLabel('agenten', { exact: true }).selectOption('p1')
  await expect(cards).toHaveCount(0)
  await page.getByLabel('Groep/rol').selectOption('')
  await expect(cards).toHaveCount(1)
  await page.getByRole('button', { name: 'Planning', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Taak aanpassen' }).first()).toBeDisabled()
  await expect(
    page.getByText('Aanpassen en verwijderen vereist de live chat met Henk.'),
  ).toBeVisible()
})

test('sessions: matches the active session by ID and keeps past tasks separate after a switch', async ({
  page,
}) => {
  const at = new Date().toISOString()
  await page.clock.setFixedTime(new Date(at))
  await page.goto('/')
  await page.getByRole('button', { name: 'Lijst', exact: true }).click()
  const sessions = [
    { id: 'recent', at, title: 'Nieuwe sessie', model: 'new-model', tokens: 57 },
    {
      id: 'resumed',
      at: new Date(Date.parse(at) - 3600000).toISOString(),
      title: 'Eerdere sessie',
      model: 'old-model',
      tokens: 0,
    },
  ]
  const envelope = { version: 1, sourceId: cfg.SOURCE_ID, mode: 'live', observedAt: at }
  const publish = async (
    sequence: number,
    task: string,
    activeSessionId?: string,
    sessionStep?: object,
  ) => {
    const result = await page.request.post('/api/v1/events', {
      headers: { authorization: `Bearer ${cfg.COLLECTOR_TOKEN}` },
      data: [
        {
          ...envelope,
          type: 'heartbeat',
          sequence,
          eventId: `beat-${sequence}`,
          data: { observing: true },
        },
        {
          ...envelope,
          type: 'agent.snapshot',
          sequence: sequence + 1,
          eventId: `agent-${sequence}`,
          agentId: 'agent',
          data: {
            name: 'Rosa',
            role: 'Tester',
            state: { kind: 'working' },
            task,
            activeSessionId,
            sessionStep,
            sessions,
            model: 'new-model',
            tokens: 57,
            visitors: [],
            jobs: [],
          },
        },
      ],
    })
    expect(result.status()).toBe(204)
  }
  await publish(1, 'Controleer import', 'resumed', {
    sessionId: 'resumed',
    at,
    kind: 'tool',
    tool: 'terminal',
    command: 'npm test',
  })
  const card = page.locator('.agent-summary')
  await expect(card).toContainText('Actieve sessie · Eerdere sessie')
  await expect(card).toContainText('Model: old-model · Tokens: 0')
  await card.click()
  const log = page.getByRole('list', { name: 'Sessieverloop' })
  await page.getByRole('button', { name: /Eerdere sessie.*Actieve sessie/ }).click()
  await expect(log).toContainText('npm test')
  await expect(log.locator('li')).toHaveCount(1)
  await publish(3, 'Controleer export', 'recent', {
    sessionId: 'resumed',
    at,
    kind: 'returned',
    tool: 'terminal',
    outcome: 'ok',
    ms: 123,
  })
  await expect(log).toContainText('Afgerond · 123 ms')
  await expect(log.locator('li')).toHaveCount(2)
  await expect(card).toContainText('Actieve sessie · Nieuwe sessie')
  await expect(card).toHaveAttribute('aria-expanded', 'true')
  await publish(5, 'Controleer resultaat', undefined, {
    sessionId: 'recent',
    at,
    kind: 'end',
    outcome: 'error',
    code: 'timeout',
  })
  await expect(log).not.toContainText('Time-out')
  await page.locator('.session-toggle').filter({ hasText: 'Nieuwe sessie' }).click()
  await expect(log).toContainText('Time-out bij de aanbieder')
  await expect(log).not.toContainText('npm test')
  await expect(log.locator('button,input,a,textarea')).toHaveCount(0)
  await expect(card).toContainText('Laatste sessie')
  await expect(page.locator('.agent-info')).toContainText('Geen actieve sessie bevestigd')
  await page.getByRole('button', { name: 'Activiteit', exact: true }).click()
  await page.getByRole('searchbox').fill('import')
  const row = page.locator('.activity-row')
  await expect(row).toHaveCount(1)
  await expect(row).toContainText('Controleer import · Eerdere sessie')
  await expect(row).toContainText('old-model')
  await expect(row).not.toContainText('Nieuwe sessie')
  await page.getByRole('button', { name: 'Account', exact: true }).click()
  await page.getByLabel('Taal', { exact: true }).selectOption('en')
  await page.keyboard.press('Escape')
  await expect(page.getByRole('heading', { name: 'Activity', exact: true })).toBeVisible()
  await expect(row).toContainText('Controleer import · Eerdere sessie')
  await expect(row).toContainText('Working')
})

test('planning: reviews edits and deletion in chat without mutating observed jobs or overwriting drafts', async ({
  page,
}) => {
  const at = new Date().toISOString()
  await page.clock.setFixedTime(new Date(at))
  const next = new Date(Date.now() + 3600000).toISOString()
  const envelope = {
    version: 1,
    sourceId: cfg.SOURCE_ID,
    mode: 'live',
    observedAt: at,
  }
  const agent = {
    name: 'Planner',
    role: 'Projectmanager',
    state: { kind: 'idle' },
    visitors: [],
    sessions: [],
    jobs: [
      { id: 'opaque-job-one', name: 'Rapport', next, result: 'ok' },
      { id: 'opaque-job-two', name: 'Rapport', next, result: 'unknown' },
      { name: 'Oude collector', next, result: 'unknown' },
    ],
  }
  const publish = (sequence: number, data: object) =>
    page.request.post('/api/v1/events', {
      headers: { authorization: `Bearer ${cfg.COLLECTOR_TOKEN}` },
      data: [
        {
          ...envelope,
          sequence,
          eventId: `beat-${sequence}`,
          type: 'heartbeat',
          data: { observing: true },
        },
        {
          ...envelope,
          sequence: sequence + 1,
          eventId: `agent-${sequence}`,
          type: 'agent.snapshot',
          agentId: 'opaque-agent',
          data,
        },
      ],
    })
  expect((await publish(1, agent)).status()).toBe(204)
  const relay = () =>
    page.request.post('/api/v1/chat/bridge', {
      headers: { authorization: `Bearer ${cfg.CHAT_BRIDGE_TOKEN}` },
      data: { poll: true },
    })
  await relay()
  await page.goto('/')
  await page.getByRole('button', { name: 'Planning', exact: true }).click()
  const jobs = page.locator('.views article.card')
  await expect(jobs).toHaveCount(3)
  await expect(jobs.nth(2).getByRole('button', { name: 'Taak aanpassen' })).toBeDisabled()
  await jobs.first().getByRole('button', { name: 'Taak aanpassen' }).click()
  let action = page.getByRole('dialog', {
    name: 'Taak aanpassen',
    exact: true,
  })
  await action.getByRole('button', { name: 'Annuleren' }).click()
  expect((await (await relay()).json()).text).toBeUndefined()
  await jobs.first().getByRole('button', { name: 'Taak aanpassen' }).click()
  action = page.getByRole('dialog', { name: 'Taak aanpassen', exact: true })
  await action
    .getByLabel('Wat moet er veranderen?')
    .fill('Voer iedere maandag om 09:00 uit, Europe/Amsterdam.')
  await action.getByRole('button', { name: 'Controleren in chat' }).click()
  const chat = page.getByRole('dialog', { name: 'Chat met Henk' })
  const draft = await chat.getByRole('textbox').inputValue()
  expect(draft).toContain('opaque-job-one')
  expect(draft).toContain('opaque-agent')
  expect(draft).toContain('iedere maandag om 09:00')
  expect((await (await relay()).json()).text).toBeUndefined()
  await chat.getByRole('button', { name: 'Sluiten', exact: true }).click()
  await jobs.nth(1).getByRole('button', { name: 'Taak verwijderen' }).click()
  action = page.getByRole('dialog', { name: 'Taak verwijderen', exact: true })
  await action.getByRole('button', { name: 'Controleren in chat' }).click()
  await expect(action.getByRole('alert')).toContainText('Er staat al een concept')
  await action.getByRole('button', { name: 'Annuleren' }).click()
  await page.getByRole('button', { name: 'Chat met Henk', exact: true }).click()
  await expect(chat.getByRole('textbox')).toHaveValue(draft)
  await chat.getByRole('button', { name: 'Versturen', exact: true }).click()
  await expect(chat.getByText('In de wachtrij')).toBeVisible()
  const edit = await (await relay()).json()
  expect(edit.text).toBe(draft)
  await page.request.post('/api/v1/chat/bridge', {
    headers: { authorization: `Bearer ${cfg.CHAT_BRIDGE_TOKEN}` },
    data: { id: edit.id, status: 'answered', text: 'Planning aangepast.' },
  })
  await chat.getByRole('button', { name: 'Sluiten', exact: true }).click()
  await expect(jobs).toHaveCount(3)
  await jobs.nth(1).getByRole('button', { name: 'Taak verwijderen' }).click()
  action = page.getByRole('dialog', { name: 'Taak verwijderen', exact: true })
  await action.getByRole('button', { name: 'Controleren in chat' }).click()
  await expect(chat.getByRole('textbox')).toHaveValue(
    /Verwijder deze geplande Hermes-taak definitief/,
  )
  await expect(chat.getByRole('textbox')).toHaveValue(/opaque-job-two/)
  await chat.getByRole('button', { name: 'Versturen', exact: true }).click()
  await expect(chat.getByText('In de wachtrij')).toBeVisible()
  expect((await (await relay()).json()).text).toContain('opaque-job-two')
  await chat.getByRole('button', { name: 'Sluiten', exact: true }).click()
  expect((await publish(3, { ...agent, jobs: [agent.jobs[0]] })).status()).toBe(204)
  await expect(jobs).toHaveCount(1)
  await page.reload()
  await page.getByRole('button', { name: 'Planning', exact: true }).click()
  await expect(jobs).toHaveCount(1)
})

test('chat: prepares a safe follow-up without resending text, files or an existing draft', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const relay = async (data: object = { poll: true, files: true }) => {
    const response = await page.request.post('/api/v1/chat/bridge', {
      headers: { authorization: `Bearer ${cfg.CHAT_BRIDGE_TOKEN}` },
      data,
    })
    expect(response.status()).toBe(200)
    return response.json()
  }
  await relay()
  await page.goto('/')
  await page.getByRole('button', { name: 'Chat met Henk' }).click()
  const chat = page.getByRole('dialog', { name: 'Chat met Henk' })
  const box = chat.getByRole('textbox')
  const send = chat.getByRole('button', { name: 'Versturen' })
  const retry = chat.getByRole('button', { name: 'Vraag veilig antwoord opnieuw' })
  const files = chat.locator('input[type=file]')
  const fixture = {
    name: 'voorbeeld.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from('Voorbeeld'),
  }
  await expect(chat.getByRole('button', { name: 'Bijlagen toevoegen' })).toBeEnabled()
  await box.fill('Beoordeel het wijzigingsvoorstel.')
  await files.setInputFiles(fixture)
  await send.click()
  await expect(chat.getByText('In de wachtrij')).toBeVisible()
  const original = await relay()
  await relay({ id: original.id, status: 'withheld' })
  await expect(retry).toBeVisible()
  await box.fill('Mijn concept uit Planning')
  await expect(retry).toBeDisabled()
  await expect(box).toHaveValue('Mijn concept uit Planning')
  await box.clear()
  await files.setInputFiles(fixture)
  await expect(retry).toBeDisabled()
  await chat.getByRole('button', { name: 'Verwijder bijlage voorbeeld.txt' }).click()
  await retry.click()
  await expect(box).toBeFocused()
  const draft = await box.inputValue()
  expect(draft).toContain('veilige samenvatting')
  expect(draft).toContain('Voer de oorspronkelijke opdracht niet opnieuw uit')
  expect(draft).not.toContain(original.text)
  await expect(retry).toBeDisabled()
  expect(await relay()).toEqual({})
  await send.click()
  await expect(chat.getByText('In de wachtrij')).toBeVisible()
  const followUp = await relay()
  expect(followUp).toEqual({ thread: original.thread, id: expect.any(String), text: draft })
  expect(followUp.id).not.toBe(original.id)
  await relay({
    id: followUp.id,
    status: 'partial',
    text: 'Klaar.\n@space:redacted\nZie agent-wiki/home.md.',
  })
  await expect(chat.getByText(/Klaar\.\s+\[AFGESCHERMD\]/)).toBeVisible()
  await expect(chat.getByRole('link', { name: 'agent-wiki/home.md' })).toHaveAttribute(
    'href',
    '#wiki/home.md',
  )
  await expect(retry).toHaveCount(2)
  await retry.first().click()
  await expect(box).not.toHaveValue(/je vorige antwoord/)
  await expect(box).toHaveValue(/op mijn bericht van/)
  expect(await relay()).toEqual({})
  const unsent = await box.inputValue()
  await chat.getByRole('button', { name: 'Sluiten' }).click()
  await page.getByRole('button', { name: 'Account', exact: true }).click()
  await page.getByLabel('Taal', { exact: true }).selectOption('en')
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: /Chat with Henk/ }).click()
  const english = page.getByRole('dialog', { name: 'Chat with Henk' })
  await expect(english.getByRole('textbox')).toHaveValue(unsent)
  await expect(english.getByText(/Klaar\.\s+\[REDACTED\]/)).toBeVisible()
  await english.getByRole('textbox').clear()
  await english.getByRole('button', { name: 'Request a safe reply' }).last().click()
  await expect(english.getByRole('textbox')).toHaveValue(/Do not repeat the original task/)
  expect(await relay()).toEqual({})
})

test('wiki: follows Markdown links and sends a scoped request only after confirmation', async ({
  page,
}) => {
  const revision = 'a'.repeat(40)
  const index = [
    { path: 'home.md', title: 'Home' },
    { path: 'a/overzicht.md', title: 'Back-ups' },
  ]
  await page.route('**/api/v1/wiki?*', async (route) => {
    const path = new URL(route.request().url()).searchParams.get('path')
    const entry = index.find((e) => e.path === path)
    if (!entry) return route.fulfill({ status: 404 })
    await route.fulfill({
      json: {
        revision,
        index,
        title: entry.title,
        description: 'Test',
        body:
          path === 'home.md'
            ? '| Link |\n|---|\n| [Open](a/overzicht.md#herstel) |'
            : '> Let op\n{.is-warning}\n\n## Herstel\n\n[Start](../home.md)\n\n## Opslag\n\n<script>alert(1)</script>',
      },
    })
  })
  await page.goto('/#wiki/home.md')
  await page.locator('table').getByRole('link', { name: 'Open' }).click()
  await expect(page.locator('#wiki-herstel')).toBeVisible()
  await expect(page.locator('.wiki-body blockquote')).toHaveText('Let op')
  await expect(page.locator('.wiki-body script')).toHaveCount(0)
  await page.goBack()
  await expect(page.locator('.wiki-body table')).toBeVisible()
  await page.route('**/api/v1/wiki/search', async (route) => {
    const { query } = route.request().postDataJSON()
    await route.fulfill({
      json: query === 'herstel' ? [{ ...index[1], snippet: 'Herstel vanuit de opslag' }] : [],
    })
  })
  await page.getByRole('searchbox').fill('onbekend')
  await expect(page.getByText('Geen pagina’s gevonden.')).toBeVisible()
  await page.getByRole('searchbox').fill('Herstel')
  await expect(page.locator('.wiki-nav')).toContainText('Herstel vanuit de opslag')
  await page.locator('.wiki-nav a').click()
  await page.getByRole('searchbox').clear()
  await expect(page.locator('.wiki-nav details')).toBeVisible()
  await page.getByText('Op deze pagina').click()
  await page.locator('.wiki-toc a').first().click()
  await page.getByText('Vraag Henk om een wijziging').click()
  await page.getByLabel('Wat moet er veranderen?').fill('Beschrijf herstel.')
  const relay = () =>
    page.request.post('/api/v1/chat/bridge', {
      data: { poll: true },
      headers: { authorization: `Bearer ${cfg.CHAT_BRIDGE_TOKEN}` },
    })
  await relay()
  await page.getByText('Controleren in chat').click()
  const chat = page.getByRole('dialog', { name: 'Chat met Henk' })
  const draft = await chat.getByRole('textbox').inputValue()
  expect(draft).toContain('pull request in example/guide')
  expect(draft).toContain('agent-wiki/a/overzicht.md')
  expect(draft).toContain(revision)
  expect(draft).toContain('Sectie: Herstel')
  expect(draft).toContain('Beschrijf herstel.')
  expect((await (await relay()).json()).text).toBeUndefined()
  await chat.getByRole('button', { name: 'Versturen' }).click()
  await expect(chat.getByText('In de wachtrij')).toBeVisible()
  const job = await (await relay()).json()
  expect(job.text).toBe(draft)
  await page.request.post('/api/v1/chat/bridge', {
    headers: { authorization: `Bearer ${cfg.CHAT_BRIDGE_TOKEN}` },
    data: {
      id: job.id,
      status: 'answered',
      text: 'Zie https://example.org/docs. [Start](https://github.com/Example/Guide/blob/main/agent-wiki/home.md) [Uitleg](https://wiki.example.org/nl/agent-wiki/a/overzicht#herstel) [Ander](https://github.com/example/other/blob/main/agent-wiki/home.md) [Extern](https://docs.example.org/nl/agent-wiki/home) [Ongeldig](javascript:alert)',
    },
  })
  const external = chat.getByRole('link', { name: 'https://example.org/docs' })
  await expect(external).toHaveAttribute('href', 'https://example.org/docs')
  await expect(external).toHaveAttribute('target', '_blank')
  await expect(chat.getByRole('link', { name: 'Ongeldig' })).toHaveCount(0)
  await expect(chat.getByRole('link', { name: 'Ander' })).toHaveAttribute('target', '_blank')
  await expect(chat.getByRole('link', { name: 'Extern' })).toHaveAttribute('target', '_blank')
  await expect(chat.getByRole('link', { name: 'Uitleg' })).toHaveAttribute(
    'href',
    '#wiki/a/overzicht.md#herstel',
  )
  await expect(chat.getByRole('link', { name: 'agent-wiki/a/overzicht.md' })).toHaveAttribute(
    'href',
    '#wiki/a/overzicht.md',
  )
  await chat.getByRole('link', { name: 'Start' }).click()
  await expect(chat).not.toBeVisible()
  await expect(page.locator('.wiki-body table')).toBeVisible()
})

test('loads a rendered office and follows the urgent agent by keyboard', async ({ page }) => {
  test.setTimeout(120000)
  // Keep Henk at his desk while comparing projections, even on slow software WebGL.
  await page.clock.setFixedTime(new Date())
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
  const team = page.locator('.team-heading button[aria-expanded]')
  const requests = page.getByRole('button', { name: /^Jij bent nodig/ })
  await expect(team).toHaveAttribute('aria-expanded', 'true')
  await expect(requests).toHaveAttribute('aria-expanded', 'true')
  await expect(page.locator('.office-heading .summary')).toBeVisible()
  await expect(page.locator('.request')).toBeVisible()
  await requests.press('Enter')
  await team.press('Enter')
  await expect(team).toHaveAttribute('aria-expanded', 'false')
  await expect(requests).toContainText('1')
  await expect(page.locator('.request')).toBeHidden()
  await team.press('Enter')
  const portraits = page.locator('.members .portrait')
  await expect(portraits).toHaveCount(7)
  const designs = await portraits.evaluateAll((icons) => icons.map((icon) => icon.innerHTML))
  expect(new Set(designs).size).toBe(designs.length)
  await projected(henk)
  const initial = await henk.boundingBox()
  await page.getByRole('button', { name: 'Draai rechts' }).click()
  await expect.poll(async () => (await henk.boundingBox())?.x).not.toEqual(initial?.x)
  const rotated = await henk.boundingBox()
  await page.keyboard.press('ArrowUp')
  await expect.poll(async () => (await henk.boundingBox())?.y).not.toEqual(rotated?.y)
  await page.keyboard.press('+')
  await expect.poll(async () => (await henk.boundingBox())?.x).not.toEqual(rotated?.x)
  const overview = await henk.boundingBox()
  await requests.press('Enter')
  await page.getByRole('button', { name: /Mag de release/ }).press('Enter')
  const panel = page.getByRole('complementary', { name: 'Mila' })
  expect(await panel.locator('.portrait').innerHTML()).toBe(designs[1])
  await expect(panel.locator('.agent-info section').first()).toContainText(
    'Releaseplanning nakijken',
  )
  await expect(panel.getByText('Geplande taken')).toBeVisible()
  await expect(panel.getByText('Live activiteit')).toBeVisible()
  await expect(henk).toBeHidden()
  await page.keyboard.press('Escape')
  await expect(panel).toBeHidden()
  await expect(henk).toBeVisible()
  await expect.poll(() => henk.boundingBox()).toEqual(overview)
  await requests.press('Enter')
  await expect(page.locator('.request')).toBeHidden()
  await page.getByLabel('Simulatie').selectOption('social')
  await expect(page.locator('.members').getByText('In overleg')).toHaveCount(4)
  await expect(page.locator('.members').getByText('Pauze')).toHaveCount(3)
  expect(await portraits.evaluateAll((icons) => icons.map((icon) => icon.innerHTML))).toEqual(
    designs,
  )
  await henk.click()
  await expect(page.getByRole('complementary', { name: 'Henk' })).toBeVisible()
  expect(errors).toEqual([])
})

test('returns from the board after the old canvas releases WebGL', async ({ page }) => {
  test.setTimeout(120000)
  await page.clock.setFixedTime(new Date())
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  const office = page.getByRole('button', { name: 'Kantoor', exact: true })
  const canvas = page.locator('.stage canvas')
  const desk = page.getByRole('button', { name: /Bekijk Henk/ })
  await projected(desk)
  const initial = await desk.boundingBox()
  await page.getByRole('button', { name: 'Draai links' }).click()
  await expect.poll(async () => (await desk.boundingBox())?.x).not.toEqual(initial?.x)
  const rotated = await desk.boundingBox()
  await page.getByRole('button', { name: 'Inzoomen' }).click()
  await expect.poll(async () => (await desk.boundingBox())?.x).not.toEqual(rotated?.x)
  const adjusted = await desk.boundingBox()
  const original = await canvas.evaluateHandle((element) => element)
  await page.getByRole('button', { name: 'Takenbord' }).click()
  await expect(page.getByRole('heading', { name: 'Takenbord' })).toBeVisible()
  await expect(canvas).toHaveCount(0)
  await original.evaluate((element) => element.dispatchEvent(new Event('webglcontextlost')))
  await original.dispose()
  await expect(office).toBeEnabled()
  await office.click()
  await projected(desk)
  await expect.poll(() => desk.boundingBox()).toEqual(adjusted)
  await page.reload()
  await projected(desk)
  await expect.poll(() => desk.boundingBox()).toEqual(adjusted)
  await page.getByRole('button', { name: 'Hele kantoor' }).click()
  await expect.poll(() => desk.boundingBox()).toEqual(initial)
  await canvas.dispatchEvent('webglcontextlost')
  await expect(page.getByText(/3D is niet beschikbaar/)).toBeVisible()
})

test('desktop zoom goes beyond 4x without scaling the menu or overlays', async ({ page }) => {
  test.setTimeout(120000)
  await page.clock.setFixedTime(new Date())
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  const desk = page.getByRole('button', { name: /Bekijk Henk/ })
  await projected(desk)
  const nav = page.getByRole('navigation')
  const menu = await nav.boundingBox()
  const controls = await page.locator('.camera').boundingBox()
  const canvas = page.locator('.stage canvas')
  const workspace = await page.locator('.workspace').boundingBox()
  await expect.poll(() => canvas.boundingBox()).toEqual(workspace)
  const requests = page.getByRole('button', { name: /^Jij bent nodig/ })
  const panelPosition = await requests.boundingBox()
  const behindPanel = () =>
    requests.evaluate((button) => {
      const rect = button.getBoundingClientRect()
      const layers = document.elementsFromPoint(rect.left + 10, rect.top + rect.height / 2)
      return (
        layers.includes(button) &&
        layers.slice(layers.indexOf(button) + 1).some((el) => el instanceof HTMLCanvasElement)
      )
    })
  expect(await behindPanel()).toBe(true)
  const labels = page.locator('.tag:visible')
  const points = () =>
    labels.evaluateAll((nodes) =>
      nodes.slice(0, 2).map((node) => {
        const rect = node.getBoundingClientRect()
        return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 }
      }),
    )
  const [a, b] = await points()
  const cdp = await page.context().newCDPSession(page)
  const fingers = (dx: number) => [
    { id: 1, x: a.x + dx, y: a.y },
    { id: 2, x: a.x, y: a.y },
  ]
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: fingers(90) })
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: fingers(135) })
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await expect
    .poll(async () => {
      const [start, end] = await points()
      return Math.hypot(end.x - start.x - 1.5 * (b.x - a.x), end.y - start.y - 1.5 * (b.y - a.y))
    })
    .toBeLessThan(4)
  expect(await page.evaluate(() => window.visualViewport?.scale)).toBe(1)
  const trackpad = (target: Locator, deltaY: number) =>
    target.evaluate(
      (el, args) => {
        const event = new WheelEvent('wheel', {
          ctrlKey: true,
          bubbles: true,
          cancelable: true,
          ...args,
        })
        el.dispatchEvent(event)
        return event.defaultPrevented
      },
      { deltaY, clientX: a.x, clientY: a.y },
    )
  const scale = async () => {
    const [start, end] = await points()
    return Math.hypot(end.x - start.x, end.y - start.y) / Math.hypot(b.x - a.x, b.y - a.y)
  }
  expect(await trackpad(desk, -140)).toBe(true)
  await expect.poll(scale).toBeGreaterThan(5)
  await page.getByRole('button', { name: 'Inzoomen' }).click()
  await expect.poll(scale).toBeGreaterThan(7)
  expect(await requests.boundingBox()).toEqual(panelPosition)
  expect(await behindPanel()).toBe(true)
  await desk.evaluate((label) => {
    for (const [type, scale] of [
      ['gesturestart', 1],
      ['gesturechange', 0.5],
      ['gesturechange', 0.25],
    ] as const) {
      const event = Object.assign(new Event(type, { bubbles: true, cancelable: true }), { scale })
      if (label.dispatchEvent(event)) throw Error('Native gesture zoom was not cancelled')
    }
  })
  await expect.poll(scale).toBeCloseTo(1.85, 1)
  const rail = (await page.locator('.rail').boundingBox())!
  await page.locator('.roster button[aria-expanded]').click()
  await page.mouse.move(rail.x + rail.width / 2, rail.y + rail.height / 2)
  await page.mouse.wheel(0, -100)
  await expect.poll(scale).toBeGreaterThan(1.92)
  expect(await nav.boundingBox()).toEqual(menu)
  expect(await page.locator('.camera').boundingBox()).toEqual(controls)
  expect(await canvas.boundingBox()).toEqual(workspace)
  await page.getByRole('button', { name: /Mag de release/ }).click()
  const panel = page.locator('.details')
  const bounds = await panel.boundingBox()
  await page.getByRole('button', { name: 'Uitzoomen' }).press('-')
  expect(await panel.boundingBox()).toEqual(bounds)
  expect(await trackpad(panel, 100)).toBe(true)
  expect(await trackpad(nav, -50)).toBe(true)
  await page.getByRole('button', { name: 'Account' }).click()
  const dialog = page.getByRole('dialog')
  const before = await dialog.boundingBox()
  expect(await trackpad(dialog, -100)).toBe(true)
  expect(await dialog.boundingBox()).toEqual(before)
})

test.describe('phone office', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })
  test('pinches past both zoom limits while keeping the phone controls fixed', async ({ page }) => {
    test.setTimeout(120000)
    await page.clock.setFixedTime(new Date())
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.goto('/')
    await expect(page.getByRole('button', { name: 'Kantoor', exact: true })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    await expect(page.locator('.team-heading button')).toHaveAttribute('aria-expanded', 'false')
    await expect(page.locator('#active-requests')).toBeHidden()
    const desk = page.locator('.tag').first()
    await projected(desk)
    const stage = (await page.locator('.stage').boundingBox())!
    const x = Math.round(stage.x + stage.width * 0.67),
      y = Math.round(stage.y + stage.height * 0.4)
    const fixed = () =>
      page
        .locator('header,nav,.rail,.camera')
        .evaluateAll((nodes) => nodes.map((node) => node.getBoundingClientRect().toJSON()))
    const before = await fixed()
    const distance = async () => {
      const pos = (await desk.boundingBox())!
      return Math.hypot(pos.x + pos.width / 2 - x, pos.y + pos.height / 2 - y)
    }
    const initial = await distance()
    const cdp = await page.context().newCDPSession(page)
    const fingers = (span: number) => [
      { id: 1, x: x - span, y },
      { id: 2, x: x + span, y },
    ]
    async function pinch(from: number, to: number) {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: fingers(from) })
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: fingers(to) })
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    }
    await pinch(16, 96)
    await expect.poll(distance).toBeGreaterThan(initial * 5.5)
    expect(await fixed()).toEqual(before)
    await pinch(100, 8)
    await expect.poll(distance).toBeLessThan(initial * 0.55)
    expect(await fixed()).toEqual(before)
    expect(await page.evaluate(() => window.visualViewport?.scale)).toBe(1)
    await page.getByRole('button', { name: 'Hele kantoor' }).click()
    await expect.poll(distance).toBeCloseTo(initial, 0)
    await page.getByRole('button', { name: 'Account' }).click()
    const overlay = page.getByRole('dialog')
    const bounds = await overlay.boundingBox()
    await pinch(20, 90)
    expect(await page.evaluate(() => window.visualViewport?.scale)).toBe(1)
    expect(await overlay.boundingBox()).toEqual(bounds)
    expect(await distance()).toBeCloseTo(initial, 0)
  })
})

test('supports outages and a changing roster without WebGL', async ({ page }) => {
  await page.addInitScript(() =>
    Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', { value: () => null }),
  )
  await page.goto('/')
  await expect(page.getByText(/3D is niet beschikbaar/)).toBeVisible()
  await page.getByLabel('Simulatie').selectOption('busy')
  await expect(page.locator('.list #team-members button')).toHaveCount(12)
  await page.getByRole('button', { name: /^Jij bent nodig/ }).click()
  await expect(page.locator('.request').first()).toContainText('Mila')
  await page.getByRole('button', { name: /^Jij bent nodig/ }).click()
  await page.getByLabel('Simulatie').selectOption('outage')
  await expect(page.getByRole('alert')).toContainText('Verbinding met collector verloren')
  await expect(page.getByText('Offline', { exact: true })).toHaveCount(0)
  await expect(page.locator('.list #team-members button')).toHaveCount(7)
})

test('phone can switch from the office to the lightweight roster', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const downloads: string[] = []
  page.on('request', (r) => downloads.push(r.url()))
  await page.goto('/')
  await expect(page.getByRole('button', { name: 'Kantoor', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  await page.getByRole('button', { name: 'Lijst', exact: true }).click()
  const nav = page.getByRole('navigation', { name: 'Hoofdnavigatie' })
  await expect(nav.locator('button svg.mdi')).toHaveCount(7)
  await expect(nav.locator('button span:visible')).toHaveCount(0)
  expect((await nav.boundingBox())!.y).toBeGreaterThan(750)
  const team = page.locator('.team-heading button')
  await team.click()
  await expect(team).toHaveAttribute('aria-expanded', 'false')
  await expect(team).toContainText('3 actief · 1 wacht · 1 fout')
  await expect(page.locator('#team-members')).not.toBeVisible()
  await team.click()
  const finn = page.getByRole('button', { name: /Finn/ })
  await finn.click()
  await expect(finn).toHaveAttribute('aria-expanded', 'true')
  const info = page.locator('.list .agent-card .agent-info')
  await expect(info).toContainText('Op bezoek:')
  await expect(info).toContainText('Actieve sessie')
  await expect(info).toContainText('npm test')
  await expect(info).toContainText('Recente sessies')
  await expect(info).toContainText('Geplande taken')
  await expect(info).toContainText('Totale werktijd: 01:09')
  await info.locator('.session-toggle').first().click()
  await expect(info.getByRole('list', { name: 'Sessieverloop' })).toContainText('Bestand lezen')
  await info.locator('.session-toggle').last().click()
  await expect(info.getByRole('list', { name: 'Sessieverloop' })).toContainText('Beurt beëindigd')
  await expect(info.getByRole('list', { name: 'Sessieverloop' })).not.toContainText('npm test')
  await expect(page.locator('.details')).toHaveCount(0)
  expect(await page.locator('.list').evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true)
  await finn.press('Enter')
  await expect(info).toHaveCount(0)
  await page.getByRole('switch', { name: 'Groeperen op rol' }).click()
  await page.getByRole('button', { name: /^Jij bent nodig/ }).click()
  await page.locator('.request').first().click()
  await expect(page.getByRole('button', { name: 'Projectmanager 1', exact: true })).toHaveAttribute(
    'aria-expanded',
    'true',
  )
  await expect(info).toContainText('Mag de release naar productie?')
  await expect(page.locator('.details')).toHaveCount(0)
  expect(downloads.every((url) => new URL(url).origin === cfg.PUBLIC_ORIGIN)).toBe(true)
})

test('offers an explicit refresh for a changed deployment, even after login expires', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.addInitScript(() =>
    Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', { value: () => null }),
  )
  await page.clock.install()
  await page.goto('/')
  await expect(page.getByText('DEMO')).toBeVisible()
  const refresh = page.getByRole('button', { name: 'Nu verversen' })
  await expect(refresh).toHaveCount(0)
  const status = await (await page.request.get('/auth/status')).json()
  expect(status.build).toMatch(/^[0-9a-f]{64}$/)
  const updated = { ...status, build: '1'.repeat(64) }
  await page.route('**/auth/status', (route) => route.fulfill({ json: updated }))
  await page.getByRole('button', { name: 'Takenbord' }).click()
  await page.clock.fastForward(31000)
  await expect(refresh).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Takenbord' })).toBeVisible()
  await expect(refresh).toBeInViewport()
  updated.stage = 'login'
  await page.evaluate(() => window.dispatchEvent(new Event('space-stream-closed')))
  await expect(page.getByRole('heading', { name: 'Welkom terug' })).toBeVisible()
  await expect(page.locator('.workspace')).toHaveCount(0)
  await expect(refresh).toBeVisible()
  await page.unroute('**/auth/status')
  await Promise.all([page.waitForEvent('load'), refresh.click()])
  await expect(page.getByText('DEMO')).toBeVisible()
  await expect(refresh).toHaveCount(0)
})

test('installs the root worker with local icons and shows no private data offline', async ({
  page,
  context,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  await expect(page.getByText('DEMO')).toBeVisible()
  const install = page.getByRole('button', { name: 'App installeren' })
  await expect(install).toBeVisible()
  await page.evaluate(() => {
    const event = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), {
      prompt: async () => {
        document.documentElement.dataset.install = 'requested'
      },
      userChoice: Promise.resolve({ outcome: 'dismissed' }),
    })
    window.dispatchEvent(event)
  })
  await install.click()
  await expect(page.locator('html')).toHaveAttribute('data-install', 'requested')
  await expect(install).toBeHidden()
  await expect
    .poll(() => page.evaluate(() => navigator.serviceWorker.controller?.scriptURL))
    .toContain('/assets/sw-')
  const manifest = await page.evaluate(async () => {
    const link = document.querySelector<HTMLLinkElement>('link[rel="manifest"]')!
    return (await fetch(link.href)).json()
  })
  expect(manifest).toMatchObject({ start_url: '/', scope: '/', display: 'standalone' })
  expect(manifest.icons).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ sizes: '192x192' }),
      expect.objectContaining({ sizes: '512x512', purpose: 'maskable' }),
    ]),
  )
  for (const icon of manifest.icons) {
    const size = await page.evaluate(async (src: string) => {
      const image = new Image()
      image.src = src
      await image.decode()
      return `${image.naturalWidth}x${image.naturalHeight}`
    }, icon.src)
    expect(size).toBe(icon.sizes)
  }
  await context.setOffline(true)
  try {
    await page.reload()
    await expect(page.getByText(/Geen verbinding/)).toBeVisible()
    await expect(page.getByText(/Mila/)).not.toBeVisible()
  } finally {
    await context.setOffline(false)
  }
})

test('filters the activity timeline and opens a read-only task from the board', async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date())
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  await page.getByRole('button', { name: 'Takenbord' }).click()
  await page.getByRole('button', { name: /Inlogflow testen/ }).click()
  const task = page.getByRole('dialog', { name: 'Taakdetails' })
  await task.getByRole('button', { name: 'Alles uitklappen' }).click()
  await expect(task.getByText('npm test')).toBeVisible()
  await expect(task).toContainText('database niet bereikbaar')
  await expect(task).toContainText('npm test')
  await expect(task).toContainText('Fout · 3100 ms')
  await task.getByRole('button', { name: 'Sluiten' }).click()
  await page.getByRole('button', { name: /Zoekfunctie bouwen/ }).click()
  await task.getByRole('button', { name: 'Alles uitklappen' }).click()
  await expect(task).toContainText('git diff …')
  await expect(task).toContainText('Denkt na')
  await expect(task).toContainText('ook zonder filters')
  await expect(task).not.toContainText('database niet bereikbaar')
  await task.getByRole('button', { name: /Bekijk agent/ }).click()
  await expect(page.getByRole('complementary', { name: 'Finn' })).toBeVisible()
  await page.getByRole('button', { name: 'Sluiten' }).click()
  await page.getByRole('button', { name: 'Activiteit' }).click()
  const roles = page.getByRole('combobox', { name: 'Alle rollen' })
  await roles.selectOption('Ontwikkelaar')
  const rows = page.locator('.activity-row')
  await expect(rows.filter({ hasText: 'Mila' })).toHaveCount(0)
  await expect(rows.filter({ hasText: 'Sam' }).first()).toBeVisible()
  await page.getByRole('searchbox').fill('npm test')
  await expect(rows).toHaveCount(1)
  await expect(rows).toContainText('Finn')
  await expect(rows).toContainText('Zoekfunctie bouwen')
  await expect(rows).toContainText('Gemini 2.5 Pro')
  await expect(rows).toContainText('Ontwikkelaar')
  expect(await page.locator('.timeline').evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(
    true,
  )
  await page.getByLabel('agenten', { exact: true }).selectOption('p4')
  await expect(page.locator('.timeline')).toContainText('Geen resultaten')
  await page.getByLabel('agenten', { exact: true }).selectOption('')
  await page.getByRole('searchbox').clear()
  await roles.selectOption('')
  await page.getByLabel('Alle statussen').selectOption('error')
  await expect(page.locator('.views button')).toHaveCount(1)
  await expect(rows).toContainText('database niet bereikbaar')
  await page.getByRole('button', { name: 'Planning' }).click()
  await expect(page.locator('.views')).toContainText('Mislukt')
})

test('shows a blocked task question without replacing the current task on mobile', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  await page.getByLabel('Simulatie').selectOption('attention')
  await expect(page.locator('#active-requests')).toBeHidden()
  await page.evaluate(() => {
    location.hash = 'requests'
  })
  await expect(page.getByRole('button', { name: /^Jij bent nodig/ })).toHaveAttribute(
    'aria-expanded',
    'true',
  )
  const question = page.getByRole('button', { name: /review zelf plaatsen/ })
  await expect(question).toContainText('Documentatie controleren')
  await question.click()
  const details = page.getByRole('complementary', { name: 'Finn' })
  await expect(details).toContainText('Zoekfunctie bouwen')
  await expect(details).toContainText('Terminal')
  await expect(details).toContainText('Openstaande taakvragen')
  await expect(details).toContainText('review zelf plaatsen')
})

test('fits 40 agents, filters project prefixes independently of membership and saves larger tables', async ({
  page,
}) => {
  test.setTimeout(180000)
  await page.clock.setFixedTime(new Date())
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const members = (start: number, n: number) => Array.from({ length: n }, (_, i) => `p${start + i}`)
  const projects = [
    { id: randomUUID(), name: 'Studio', capacity: 16, members: members(0, 15), manager: 'p1' },
    { id: randomUUID(), name: 'Nova', capacity: 12, members: members(24, 12) },
    { id: randomUUID(), name: 'Orion', members: members(16, 8) },
  ]
  const save = await page.request.post('/api/v1/wardrobe', {
    headers: { origin: cfg.PUBLIC_ORIGIN },
    data: { revision: 0, data: { roles: [], members: [], projects } },
  })
  expect(save.status()).toBe(200)
  await page.goto('/')
  await page.getByLabel('Simulatie').selectOption('garden')
  await expect(page.locator('.tag')).toHaveCount(40)
  const banners = page.locator('.table-banner')
  await projected(banners.first())
  await expect
    .poll(() =>
      banners.evaluateAll((nodes) =>
        nodes.every((node) => {
          const r = node.getBoundingClientRect()
          return (
            r.width > 0 &&
            r.top >= 0 &&
            r.bottom <= innerHeight &&
            r.left >= 0 &&
            r.right <= innerWidth
          )
        }),
      ),
    )
    .toBe(true)
  const click = async (name: string) => page.getByRole('button', { name, exact: true }).click()
  await click('Lijst')
  await expect(page.locator('.identity').filter({ hasText: 'Atlas-Finn' })).toContainText(
    'Ontwikkelaar · Studio',
  )
  const edit = async () => {
    await click('Account')
    await click('Kantoorindeling')
    await click('Projecttafels')
  }
  await edit()
  const capacity = page.getByLabel('Tafelgrootte')
  await expect(capacity).toHaveValue('16')
  await expect(capacity.locator('[value="12"]')).toBeDisabled()
  await page.getByLabel('Projectprefix', { exact: true }).fill('atlas-')
  const prefix = page.getByLabel('Filter op projectprefix')
  const assigned = page.getByLabel('Filter op toewijzing')
  const search = page.getByRole('searchbox')
  const candidates = page.locator('.table-members label')
  await prefix.selectOption('with')
  await expect(candidates).toHaveCount(12)
  await assigned.selectOption('away')
  await expect(candidates).toHaveCount(9)
  await search.fill('reviewer')
  await expect(candidates.filter({ hasText: 'Atlas-Noor' })).toHaveCount(1)
  await assigned.selectOption('free')
  await expect(candidates).toHaveCount(1)
  await candidates.getByRole('checkbox').click()
  await expect(candidates).toHaveCount(0)
  await search.fill('')
  await assigned.selectOption('here')
  await prefix.selectOption('without')
  await expect(candidates).toHaveCount(12)
  await expect(page.locator('.table-mark')).toContainText('16/16')
  await page.locator('.table-scroll aside button').filter({ hasText: 'Nova' }).click()
  await expect(capacity).toHaveValue('12')
  await expect(capacity.locator('[value="8"]')).toBeDisabled()
  await capacity.selectOption('16')
  await expect(page.getByRole('checkbox', { name: /^Orion-Henk/ })).toBeEnabled()
  await click('Opslaan')
  await expect(page.getByText('Opgeslagen')).toBeVisible()
  await page.keyboard.press('Escape')
  const stored = await (await page.request.get('/api/v1/wardrobe')).json()
  expect(stored.data.projects[0]).toMatchObject({
    prefix: 'atlas-',
    manager: 'p1',
    members: members(0, 16),
  })
  expect(stored.data.projects[1].capacity).toBe(16)
})

test('persists a full project table and logo, moves a manager and returns a specialist home', async ({
  page,
}) => {
  test.setTimeout(120000)
  await page.clock.setFixedTime(new Date())
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  const click = async (name: string) => page.getByRole('button', { name, exact: true }).click()
  const tables = async () => {
    await click('Account')
    await click('Kantoorindeling')
    await click('Projecttafels')
  }
  const add = async (name: string) => {
    await page.getByLabel('Nieuwe projectnaam').fill(name)
    await click('Tafel toevoegen')
  }
  const save = async () => {
    await click('Opslaan')
    await expect(page.getByText('Opgeslagen')).toBeVisible()
    await page.keyboard.press('Escape')
  }
  await page.getByLabel('Simulatie').selectOption('busy')
  await expect(page.locator('.table-banner').filter({ hasText: 'Security' })).toBeVisible({
    timeout: 45000,
  })
  await tables()
  await add('DiscVault')
  for (const name of ['Mila', 'Finn', 'Noor', 'Sam', 'Tess', 'Olivier', 'Zoë', 'Yara'])
    await page.getByRole('checkbox', { name: new RegExp(name) }).check()
  await expect(page.getByRole('checkbox', { name: /Henk/ })).toBeDisabled()
  await page.getByLabel('Projectmanager (PjM)').selectOption({ label: 'Mila' })
  await page.getByLabel('Logo kiezen').setInputFiles('public/icon-192.png')
  await expect(page.locator('.table-mark img')).toBeVisible()
  await add('Marktkraam')
  await expect(page.getByRole('checkbox', { name: /Mila/ })).toBeDisabled()
  await save()
  const banner = page.locator('.table-banner').filter({ hasText: 'DiscVault' })
  await expect(banner).toContainText('PjM · Mila')
  await expect(banner.locator('img')).toBeVisible()
  await page.reload()
  await expect(banner).toBeVisible({ timeout: 45000 })
  await expect
    .poll(() =>
      banner
        .locator('img')
        .evaluate((image) => image instanceof HTMLImageElement && image.naturalWidth > 0),
    )
    .toBe(true)
  await click('Lijst')
  const manager = page.locator('.agent-summary').filter({ hasText: 'Mila' })
  await expect(manager).toContainText('DiscVault · PjM')
  await manager.click()
  await expect(page.locator('.assigned-table')).toContainText('PjM · Mila')
  await tables()
  await page.getByRole('checkbox', { name: /Tess/ }).uncheck()
  await click('Werkplekken')
  await expect(page.locator('.studio-options button').filter({ hasText: 'Tess' })).toContainText(
    'Security',
  )
  await page.locator('.studio-options button').filter({ hasText: 'Mila' }).click()
  await page
    .getByRole('combobox', { name: 'Projecttafel', exact: true })
    .selectOption({ label: 'Marktkraam · 0/8' })
  await save()
  await expect(manager).toContainText('Marktkraam')
  await expect(manager).not.toContainText('PjM')
  await tables()
  await expect(page.getByLabel('Projectmanager (PjM)')).toHaveValue('')
  await click('Tafel verwijderen')
  await click('Tafel verwijderen')
  await save()
  await tables()
  await expect(page.locator('.table-mark')).toContainText('Marktkraam')
  await expect(page.locator('.table-scroll .studio-options')).not.toContainText('DiscVault')
})

test('edits a role, pins a desk and reopens the saved design and About page', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.addInitScript(() =>
    Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', { value: () => null }),
  )
  await page.goto('/')
  const open = async (name: string) => page.getByRole('button', { name, exact: true }).click()
  const portrait = page.locator('.list button').filter({ hasText: 'Finn' }).locator('.portrait')
  const initial = await portrait.innerHTML()
  await open('Account')
  await open('Rollen & uiterlijk')
  await page.locator('.studio-options button').filter({ hasText: 'Coder' }).click()
  await page.getByRole('combobox', { name: 'Outfit', exact: true }).selectOption('security')
  await open('Opslaan')
  await expect(page.getByText('Opgeslagen')).toBeVisible()
  await open('Terug')
  await open('Kantoorindeling')
  await page.locator('.studio-options button').filter({ hasText: 'Finn' }).click()
  await page.getByRole('combobox', { name: 'Vaste werkplek' }).selectOption('0')
  await open('Opslaan')
  await expect(page.getByText('Opgeslagen')).toBeVisible()
  await page.reload()
  await expect.poll(() => portrait.innerHTML()).not.toEqual(initial)
  await open('Account')
  await open('Kantoorindeling')
  await expect(page.locator('.seat-plan button').first()).toContainText('Finn')
  await page.locator('.studio-options button').filter({ hasText: 'Mila' }).click()
  await expect(
    page.getByRole('combobox', { name: 'Vaste werkplek' }).locator('option[value="0"]'),
  ).toBeDisabled()
  await open('Terug')
  await open('Rollen & uiterlijk')
  await page.getByLabel('Nieuwe rol').fill('Ontwerper')
  await open('Toevoegen')
  await open('Per agent')
  await page.locator('.studio-options button').filter({ hasText: 'Finn' }).click()
  await page.getByRole('combobox', { name: 'Rol toewijzen' }).selectOption({ label: 'Ontwerper' })
  await page.getByLabel('Eigen outfit voor deze agent').check()
  await page.getByRole('combobox', { name: 'Outfit', exact: true }).selectOption('writer')
  await open('Opslaan')
  await expect(page.getByText('Opgeslagen')).toBeVisible()
  await page.reload()
  await expect(
    page.locator('.list #team-members button').filter({ hasText: 'Finn' }),
  ).toContainText('Ontwerper')
  await open('Account')
  await open('Rollen & uiterlijk')
  await open('Per agent')
  await page.locator('.studio-options button').filter({ hasText: 'Finn' }).click()
  await expect(page.getByRole('combobox', { name: 'Outfit', exact: true })).toHaveValue('writer')
  await open('Terug')
  await open('Over deze app')
  await expect(page.locator('.about-brand')).toContainText(/Versie \d+\.\d+\.\d+/)
  await page.getByText('Componenten en licenties').click()
  await expect(page.getByText('Three.js', { exact: true })).toBeVisible()
})

test('live: standalone session survives reopening without signing in a browser tab', async ({
  page,
}) => {
  await page.addInitScript(() => Object.defineProperty(navigator, 'standalone', { value: true }))
  await page.goto('/')
  await page.getByLabel('Installatiesleutel').fill(cfg.SETUP_KEY)
  await page.getByRole('button', { name: 'Verder' }).click()
  await page.getByRole('button', { name: 'Wachtwoord met MFA', exact: true }).click()
  await page.getByLabel('Gebruikersnaam').fill('owner')
  await page.getByLabel('Wachtwoord', { exact: true }).fill(secret())
  await page.getByRole('button', { name: 'Verder' }).click()
  const token = await page.locator('code').innerText()
  await page.getByLabel('Zescijferige code').fill(new TOTP({ secret: token }).generate())
  await page.getByRole('button', { name: 'Bevestigen' }).click()
  const ready = page.getByText('Nog geen agenten ontvangen')
  await expect(ready).toBeVisible()
  const renewal = page.waitForResponse('**/auth/open')
  await page.reload()
  expect(await (await renewal).headerValue('set-cookie')).toContain('Max-Age=1209600')
  await expect(ready).toBeVisible()
  expect((await (await page.request.get('/auth/status')).json()).stage).toBe('login')
  await page.getByRole('button', { name: 'Account' }).click()
  await page.getByRole('button', { name: 'Uitloggen' }).click()
  await expect(page.getByRole('heading', { name: 'Welkom terug' })).toBeVisible()
  await expect(page.locator('.welcome .primary')).toHaveText('Wachtwoord met MFA')
})

test('live: passkey setup, logout and login, authenticated event stream and text-only content', async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperties(navigator, {
      setAppBadge: {
        value: async (count: number) => {
          document.documentElement.dataset.badge = String(count)
        },
      },
      clearAppBadge: {
        value: async () => {
          document.documentElement.dataset.badge = '0'
        },
      },
    })
  })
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
  await expect(page.getByRole('heading', { name: 'Welkom terug' })).toBeVisible()
  await expect(page.locator('.welcome .primary')).toHaveText('Inloggen met passkey')
  await expect(page.getByText('Of log in met')).toHaveCount(0)
  const hero = page.getByRole('img', { name: /Henk zweeft/ })
  await expect(hero).toBeInViewport()
  await expect
    .poll(() => hero.evaluate((img: HTMLImageElement) => img.naturalWidth))
    .toBeGreaterThan(0)
  await expect(page.getByRole('button', { name: 'Wachtwoord met MFA' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Inloggen met passkey' }).click()
  await expect(page.getByText('Nog geen agenten ontvangen')).toBeVisible()
  await page.getByRole('button', { name: 'Lijst', exact: true }).click()
  const envelope = {
    version: 1,
    mode: 'live',
    sourceId: 'office',
    observedAt: new Date().toISOString(),
  }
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
          state: {
            kind: 'waiting',
            request: '@space:approval',
            urgency: 2,
            since: envelope.observedAt,
          },
          sessions: [],
          jobs: [],
          visitors: [],
        },
      },
    ],
  })
  expect(sent.status()).toBe(204)
  await expect(page.locator('.list').getByText('<b>New</b>')).toBeVisible()
  await expect(page.locator('.request')).toBeHidden()
  await page.getByRole('button', { name: /^Jij bent nodig/ }).click()
  await expect(page.locator('.request')).toContainText('Goedkeuring nodig')
  await expect(page.locator('html')).toHaveAttribute('data-badge', '1')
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
  await expect(page.locator('.list #team-members button')).toContainText('In overleg')
  await expect(page.locator('.list #team-members button')).toContainText('Groepsgesprek')
  await expect(page.locator('.request')).toHaveCount(0)
  await expect(page.locator('html')).toHaveAttribute('data-badge', '0')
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
  await expect(chat.getByText('In de wachtrij')).toBeVisible()
  const job = await (await relay({ poll: true })).json()
  expect(job.text).toBe('Is de review klaar?')
  await chat.getByRole('textbox').fill('En de documentatie?')
  await chat.getByRole('textbox').press('Enter')
  await expect(chat.getByText('En de documentatie?')).toBeVisible()
  expect(await (await relay({ poll: true })).json()).toEqual({})
  await page.keyboard.press('Escape')
  expect((await relay({ id: job.id, status: 'answered', text: '<b>Nog niet</b>' })).ok()).toBe(true)
  const followUp = await (await relay({ poll: true })).json()
  expect(followUp.text).toBe('En de documentatie?')
  await expect(page.locator('html')).toHaveAttribute('data-badge', '1')
  await page.getByRole('button', { name: /Chat met Henk · 1 ongelezen/ }).click()
  await expect(chat.getByText('<b>Nog niet</b>')).toBeVisible()
  await expect(page.locator('html')).toHaveAttribute('data-badge', '0')
  await page.keyboard.press('Escape')
  await expect(chat).not.toBeVisible()
  // Keep software WebGL compilation out of the simulated bridge's 15-second online window.
  await page.addInitScript(() =>
    Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', { value: () => null }),
  )
  await page.reload()
  await page.getByRole('button', { name: 'Chat met Henk' }).click()
  await expect(chat.getByText('<b>Nog niet</b>')).toBeVisible()
  await relay({ id: followUp.id, status: 'answered', text: 'Volgt.' })
  await expect(chat.getByText('Volgt.')).toBeVisible()
  await expect(page.locator('html')).toHaveAttribute('data-badge', '0')
  await relay({ poll: true, files: true })
  await page.reload()
  await page.getByRole('button', { name: 'Chat met Henk' }).click()
  await expect(chat.getByRole('button', { name: 'Bijlagen toevoegen' })).toBeEnabled()
  const drop = await page.evaluateHandle(() => {
    const dt = new DataTransfer()
    dt.items.add(new File(['Voorbeeldtekst'], 'voorbeeld.md', { type: 'text/markdown' }))
    return dt
  })
  await chat.locator('.chat-log').dispatchEvent('dragover', { dataTransfer: drop })
  await expect(chat.getByText('Laat je bijlagen hier los')).toBeVisible()
  await chat.locator('.chat-log').dispatchEvent('drop', { dataTransfer: drop })
  await expect(chat.getByRole('button', { name: /Verwijder bijlage voorbeeld.md/ })).toBeVisible()
  await chat.locator('input[type=file]').setInputFiles('public/icon-192.png')
  await chat.getByRole('textbox').evaluate(async (input) => {
    const dt = new DataTransfer()
    dt.items.add(
      new File([await (await fetch('/icon-192.png')).blob()], 'screenshot.png', {
        type: 'image/png',
      }),
    )
    input.dispatchEvent(
      new ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData: dt }),
    )
  })
  await expect(chat.getByRole('button', { name: 'Verwijder bijlage screenshot.png' })).toBeVisible()
  await chat.getByRole('button', { name: 'Verwijder bijlage icon-192.png' }).click()
  const chatUrl = '**/api/v1/chat'
  await page.route(chatUrl, (route) =>
    route.request().method() === 'POST' ? route.fulfill({ status: 413 }) : route.continue(),
  )
  await chat.getByRole('button', { name: 'Versturen' }).click()
  await expect(chat.getByRole('alert')).toContainText('uploadlimiet')
  await page.unroute(chatUrl)
  await chat.getByRole('button', { name: 'Versturen' }).click()
  await expect(chat.locator('.chat-file')).toHaveCount(2)
  await expect
    .poll(() =>
      chat.locator('.chat-file img').evaluate((img) => (img as HTMLImageElement).naturalWidth),
    )
    .toBe(192)
  const fileJob = await (await relay({ poll: true, files: true })).json()
  expect(fileJob.files.map((file: { name: string }) => file.name)).toEqual([
    'voorbeeld.md',
    'screenshot.png',
  ])
  await relay({ id: fileJob.id, status: 'answered', text: '', files: [fileJob.files[0]] })
  await expect(chat.locator('.chat-file')).toHaveCount(3)
  const download = page.waitForEvent('download')
  await chat.locator('.chat-file').last().click()
  expect((await download).suggestedFilename()).toBe('voorbeeld.md')
})
