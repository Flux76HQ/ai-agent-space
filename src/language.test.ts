import { expect, it } from 'vitest'
import { captionTranslator, localizeSpace, messages, preference, resolveLanguage } from './language'
import { simulator } from './simulator'

it('resolves regional browser languages in order and honours an explicit choice', () => {
  expect(resolveLanguage('auto', ['fr-FR', 'nl-BE', 'en-US'])).toBe('nl')
  expect(resolveLanguage('auto', ['en-GB', 'nl-NL'])).toBe('en')
  expect(resolveLanguage('nl', ['en-US'])).toBe('nl')
  expect(resolveLanguage(preference('unknown'), ['de-DE'])).toBe('en')
})

it('translates only reserved captions in display fields, not agent content or IDs', () => {
  const english = captionTranslator(messages.en)
  const dutch = captionTranslator(messages.nl)
  expect(english('reason', '@space:approval')).toBe('Approval required')
  expect(dutch('reason', '@space:approval')).toBe('Goedkeuring nodig')
  expect(english('agentId', '@space:approval')).toBe('@space:approval')
  expect(english('task', 'Controleer @space:approval')).toBe('Controleer @space:approval')
  expect(english('title', '@space:future')).toBe('@space:future')
})

it('renders live requests and their history in either language without changing the source', () => {
  const now = Date.now()
  const space = simulator(now, 'live')(now)
  const { agent } = space.agents.get('p1')!
  const waiting = {
    kind: 'waiting' as const,
    request: '@space:approval',
    urgency: 2,
    since: new Date(now).toISOString(),
  }
  agent.state = waiting
  agent.activity[0].state = waiting
  agent.name = 'Mijn agent'
  agent.sessions[0].title = '@space:session'
  const en = localizeSpace(space, captionTranslator(messages.en)).agents.get('p1')!.agent
  const nl = localizeSpace(space, captionTranslator(messages.nl)).agents.get('p1')!.agent
  expect(en.state).toMatchObject({ request: 'Approval required' })
  expect(en.activity[0].state).toEqual(en.state)
  expect(nl.state).toMatchObject({ request: 'Goedkeuring nodig' })
  expect(nl.sessions[0].title).toBe('Sessie zonder titel')
  expect(en.name).toBe('Mijn agent')
  expect(agent.state.request).toBe('@space:approval')
  expect(agent.sessions[0].title).toBe('@space:session')
})
