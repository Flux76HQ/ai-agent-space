import {
  ArrowRightLeft,
  BadgeHelp,
  Brain,
  CircleAlert,
  Coffee,
  FileStack,
  GitBranch,
  Globe,
  Hand,
  Hourglass,
  Keyboard,
  Terminal,
  Unplug,
  Users,
  type LucideIcon,
} from 'lucide-react'
import type { State } from './events'
import { useLanguage } from './i18n'

const icons: Record<State['kind'], LucideIcon> = {
  working: Keyboard,
  thinking: Brain,
  waiting: Hand,
  tool: Terminal,
  idle: Coffee,
  error: CircleAlert,
  handoff: ArrowRightLeft,
  meeting: Users,
  unknown: BadgeHelp,
  stale: Hourglass,
  offline: Unplug,
}
export function Status({ state }: { state: State }) {
  const { describe } = useLanguage()
  const Icon =
    state.kind === 'tool'
      ? { terminal: Terminal, browser: Globe, github: GitBranch, files: FileStack }[state.tool]
      : icons[state.kind]
  return (
    <span className={'status ' + state.kind} title={describe(state)}>
      <Icon size={15} />
      <span>{describe(state)}</span>
    </span>
  )
}
