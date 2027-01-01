import { en } from './en'
import { nl, type Messages } from './nl'
import type { Space, State } from './events'

export const messages = { nl, en }
export type Language = keyof typeof messages
export type Preference = Language | 'auto'

export function preference(value: string | null): Preference {
  return value === 'nl' || value === 'en' ? value : 'auto'
}

export function resolveLanguage(choice: Preference, languages: readonly string[]): Language {
  if (choice !== 'auto') return choice
  for (const tag of languages) {
    const code = tag.toLowerCase().split('-')[0]
    if (code === 'nl' || code === 'en') return code
  }
  return 'en'
}

export function captionTranslator(t: Messages) {
  const captions = new Map(Object.entries(t.captions))
  return (key: string, value: string) => {
    if (!value.startsWith('@space:')) return value
    if (!['name', 'role', 'title', 'task', 'request', 'reason', 'lastError', 'label'].includes(key))
      return value
    return captions.get(value.slice(7)) ?? value
  }
}

// Localise the projection, not the stored events. A language change must not reconnect
// the stream, discard history, or turn a translated string into an agent identifier.
export function localizeSpace(
  space: Space,
  translate: ReturnType<typeof captionTranslator>,
): Space {
  const state = (s: State): State => {
    if (s.kind === 'waiting') return { ...s, request: translate('request', s.request) }
    if (s.kind === 'error') return { ...s, reason: translate('reason', s.reason) }
    return s
  }
  const agents = new Map(space.agents)
  for (const [id, { agent, sequence }] of agents) {
    agents.set(id, {
      sequence,
      agent: {
        ...agent,
        name: translate('name', agent.name),
        role: agent.role && translate('role', agent.role),
        task: agent.task && translate('task', agent.task),
        lastError: agent.lastError && translate('lastError', agent.lastError),
        state: state(agent.state),
        visitors: agent.visitors.map((v) => ({ ...v, role: translate('role', v.role) })),
        jobs: agent.jobs.map((j) => ({ ...j, name: translate('name', j.name) })),
        notices: agent.notices?.map((n) => ({ ...n, label: translate('label', n.label) })),
        sessions: agent.sessions.map((s) => ({ ...s, title: translate('title', s.title) })),
        activity: agent.activity.map((a) => ({
          ...a,
          state: state(a.state),
          task: a.task && translate('task', a.task),
          sessionTitle: a.sessionTitle && translate('title', a.sessionTitle),
        })),
      },
    })
  }
  const tasks = new Map(space.tasks)
  for (const [id, task] of tasks) {
    const input = task.input
    tasks.set(id, {
      ...task,
      title: translate('title', task.title),
      input: input?.request ? { ...input, request: translate('request', input.request) } : input,
    })
  }
  return { ...space, agents, tasks }
}

// Workers cannot read localStorage. Only this preference, never page data, goes in the cache.
export const languageCache = 'space-language'
export const languagePath = '/.space-language'
