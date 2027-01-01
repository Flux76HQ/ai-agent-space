import { z } from 'zod'
import type { Agent } from './events.ts'

export const outfits = [
  'lead',
  'manager',
  'coder',
  'review',
  'security',
  'writer',
  'standard',
  'visitor',
] as const
export const departments = ['management', 'content', 'development', 'quality', 'general'] as const
export const desks = ['oak', 'technical', 'inspection', 'library', 'plain'] as const
export const crowns = [
  'audio',
  'aerial',
  'twin',
  'peak',
  'leaf',
  'fin',
  'crest',
  'beret',
  'radio',
  'none',
] as const
export const glasses = ['none', 'round', 'square'] as const
export const emblems = [
  'pin',
  'calendar',
  'code',
  'check',
  'shield',
  'pen',
  'ring',
  'pass',
] as const
export const grades = ['junior', 'medior', 'senior', 'lead'] as const
export const variations = ['none', 'subtle', 'full'] as const
export type Outfit = (typeof outfits)[number]
const colour = z.string().regex(/^#[0-9a-f]{6}$/i)
const uniform = z.strictObject({
  outfit: z.enum(outfits),
  paint: colour,
  accent: colour,
  crown: z.enum(crowns),
  glasses: z.enum(glasses),
  emblem: z.enum(emblems),
  department: z.enum(departments),
  desk: z.enum(desks),
  variation: z.enum(variations),
})
export type Uniform = z.infer<typeof uniform>
const roleKey = z
  .string()
  .trim()
  .min(1)
  .max(150)
  .refine((k) => isOutfit(k) || /^custom:\S[^\p{C}]*$/u.test(k))
export const tableCapacities = [8, 12, 16] as const
export const defaultCapacity = tableCapacities[0]
export const maxProjects = 32
export const maxLogoLength = 32768
const logo = z
  .string()
  .max(maxLogoLength)
  .regex(/^data:image\/png;base64,iVBORw0KGgo[A-Za-z0-9+/]+={0,2}$/)
const project = z
  .strictObject({
    id: z.uuid(),
    name: z
      .string()
      .trim()
      .min(1)
      .max(48)
      .regex(/^[^\p{C}]+$/u),
    logo: logo.optional(),
    prefix: z
      .string()
      .trim()
      .max(48)
      .regex(/^[^\p{C}]*$/u)
      .optional(),
    capacity: z.literal(tableCapacities).optional(),
    members: z.array(z.string().min(1).max(96)).max(16),
    manager: z.string().min(1).max(96).optional(),
  })
  .refine((p) => p.members.length <= (p.capacity ?? defaultCapacity))
  .refine((p) => !p.manager || p.members.includes(p.manager))
export type Project = z.infer<typeof project>
export const wardrobeSchema = z
  .strictObject({
    projects: z.array(project).max(maxProjects).optional(),
    teamLogos: z.strictObject({ security: logo.optional(), writer: logo.optional() }).optional(),
    roles: z.array(z.strictObject({ key: roleKey, style: uniform })).max(256),
    members: z
      .array(
        z.strictObject({
          id: z.string().min(1).max(96),
          role: roleKey.optional(),
          grade: z.enum(grades).optional(),
          style: uniform.optional(),
          seat: z.int().min(0).max(499).optional(),
        }),
      )
      .max(500),
  })
  .refine(({ roles, members, projects = [] }) => {
    const seats = members.flatMap((m) => (m.seat === undefined ? [] : [m.seat]))
    const assigned = projects.flatMap((p) => p.members)
    return (
      new Set(projects.map((p) => p.id)).size === projects.length &&
      new Set(projects.map((p) => p.name.toLocaleLowerCase('nl'))).size === projects.length &&
      new Set(assigned).size === assigned.length &&
      new Set(roles.map((r) => r.key)).size === roles.length &&
      new Set(members.map((m) => m.id)).size === members.length &&
      new Set(seats).size === seats.length
    )
  })
export type Wardrobe = z.infer<typeof wardrobeSchema>
export const emptyWardrobe: Wardrobe = { roles: [], members: [] }
export function moveMember(settings: Wardrobe, agentId: string, tableId: string) {
  return {
    ...settings,
    projects: settings.projects?.map((project) => {
      if (project.id === tableId)
        return project.members.includes(agentId)
          ? project
          : { ...project, members: [...project.members, agentId] }
      if (!project.members.includes(agentId)) return project
      return {
        ...project,
        members: project.members.filter((id) => id !== agentId),
        manager: project.manager === agentId ? undefined : project.manager,
      }
    }),
  }
}
export const graphite = '#263341'
export const alloy = '#85959e'

function preset(
  outfit: Outfit,
  paint: string,
  accent: string,
  crown: Uniform['crown'],
  specs: Uniform['glasses'],
  emblem: Uniform['emblem'],
  department: Uniform['department'],
  desk: Uniform['desk'],
): Uniform {
  return {
    outfit,
    paint,
    accent,
    crown,
    glasses: specs,
    emblem,
    department,
    desk,
    variation: 'subtle',
  }
}
export const presets = {
  lead: preset('lead', '#223c60', '#f2b74b', 'audio', 'square', 'pin', 'management', 'oak'),
  manager: preset(
    'manager',
    '#b35b28',
    '#f9dd9c',
    'aerial',
    'none',
    'calendar',
    'management',
    'oak',
  ),
  coder: preset('coder', '#265dbd', '#93def6', 'audio', 'none', 'code', 'development', 'technical'),
  review: preset('review', '#31715b', '#c9e8bb', 'twin', 'round', 'check', 'quality', 'inspection'),
  security: preset(
    'security',
    '#303b4c',
    '#ed5144',
    'radio',
    'none',
    'shield',
    'quality',
    'inspection',
  ),
  writer: preset('writer', '#8f334d', '#f2b26a', 'beret', 'round', 'pen', 'content', 'library'),
  standard: preset('standard', '#55798a', '#a8e3db', 'fin', 'none', 'ring', 'general', 'plain'),
  visitor: preset('visitor', '#89929f', '#f3bb66', 'aerial', 'none', 'pass', 'general', 'plain'),
}
export function isOutfit(key: string): key is Outfit {
  return Object.hasOwn(presets, key)
}
const normalize = (value: string) =>
  value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[-_]+/g, ' ')
export const searchText = (value: string) =>
  normalize(value)
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()

// An observed name is a search hint, never an assignment or a source of permissions.
export function matchesProjectPrefix(person: Pick<Person, 'name' | 'role'>, project: Project) {
  const prefix = searchText(project.prefix?.trim() || project.name)
  if (!prefix) return false
  return [person.name, person.role ?? ''].some((value) => {
    const text = searchText(value)
    return text === prefix || text.startsWith(`${prefix} `) || text === `pjm ${prefix}`
  })
}
export function detectRole(role?: string, name = '') {
  const source = normalize(role || name)
  if (/\b(cyber\s*security|security|beveiliging|cyberveiligheid)/.test(source)) return 'security'
  if (/\b(project\s*(manager|leider)|pjm\b|planner|scrum\s*master)/.test(source)) return 'manager'
  if (/\b(coordinator|directeur|director|executive|orchestrator)\b/.test(source)) return 'lead'
  if (/\b(reviewer|review|tester|qa|controleur|quality)/.test(source)) return 'review'
  if (/\b(coder|developer|ontwikkelaar|programmeur|software engineer)/.test(source)) return 'coder'
  if (/\b(writer|documentati|documentation|schrijver|redacteur)/.test(source)) return 'writer'
  if (/\b(visitor|bezoeker|subagent)\b/.test(source)) return 'visitor'
  return role ? `custom:${role.trim()}` : 'standard'
}
type Person = Pick<Agent, 'id' | 'name' | 'role'>
export function roleStyle(settings: Wardrobe, key: string): Uniform {
  return (
    settings.roles.find((r) => r.key === key)?.style ?? presets[isOutfit(key) ? key : 'standard']
  )
}
export function assignment(settings: Wardrobe, person: Person) {
  const member = settings.members.find((m) => m.id === person.id)
  const role = member?.role ?? detectRole(person.role, person.name)
  const words = normalize(`${person.role ?? ''} ${person.name}`)
  const grade =
    member?.grade ??
    grades.find((g) => words.split(/\s+/).includes(g)) ??
    (role === 'lead' ? 'lead' : 'medior')
  return {
    role,
    grade,
    style: member?.style ?? roleStyle(settings, role),
    seat: member?.seat,
    displayRole: member?.role ? undefined : person.role,
  }
}

// Stable identity details are independent of the order in the roster.
export function look(id: string, style: Uniform, grade: (typeof grades)[number] = 'medior') {
  let seed = 2166136261
  for (const c of id) seed = Math.imul(seed ^ c.charCodeAt(0), 16777619) >>> 0
  const amount = { none: 0, subtle: 1, full: 2 }[style.variation]
  const tint = Number.parseInt(style.paint.slice(1), 16)
  const delta = amount * (((seed >>> 6) % 19) - 9)
  const paint =
    '#' +
    [16, 8, 0]
      .map((shift) =>
        Math.max(0, Math.min(255, ((tint >>> shift) & 255) + delta))
          .toString(16)
          .padStart(2, '0'),
      )
      .join('')
  const security = style.outfit === 'security'
  return {
    ...style,
    paint,
    grade,
    shell: security ? '#657381' : '#fff8e8',
    light: security ? '#ffad88' : style.accent,
    eyes: amount ? (seed >>> 10) % 4 : 1,
    width: 1 + amount * (((seed >>> 12) % 5) - 2) * 0.018,
    height: 1 + amount * (((seed >>> 20) % 5) - 2) * 0.023,
    side: amount && seed & 1 ? 1 : -1,
    rhythm: 1 + amount * (((seed >>> 5) % 9) - 4) * 0.021,
  }
}
export type Look = ReturnType<typeof look>

export function planDesks(agents: Person[], settings: Wardrobe) {
  const planned = agents.map((a) => ({ id: a.id, ...assignment(settings, a) }))
  const result = Array<string>(agents.length).fill('')
  const free = planned.filter((a) => {
    if (a.seat === undefined || a.seat >= result.length) return true
    result[a.seat] = a.id
    return false
  })
  free.sort(
    (a, b) =>
      departments.indexOf(a.style.department) - departments.indexOf(b.style.department) ||
      a.role.localeCompare(b.role, 'nl') ||
      a.id.localeCompare(b.id, 'en'),
  )
  let next = 0
  return result.map((id) => id || free[next++].id)
}

export type Table = {
  id: string
  capacity: (typeof tableCapacities)[number]
  team?: 'security' | 'writer'
  name: string
  logo?: string
  members: string[]
  manager?: string
}

export function planOffice(
  agents: Person[],
  settings: Wardrobe,
  names: Record<'security' | 'writer', string>,
) {
  const present = new Set(agents.map((a) => a.id))
  const tables: Table[] = (settings.projects ?? []).map((project) => {
    const members = project.members.filter((id) => present.has(id))
    if (project.manager && members.includes(project.manager)) {
      members.splice(members.indexOf(project.manager), 1)
      members.unshift(project.manager)
    }
    return { ...project, capacity: project.capacity ?? defaultCapacity, members }
  })
  const assigned = new Set(tables.flatMap((table) => table.members))
  const home = { security: [] as string[], writer: [] as string[] }
  const teams = new Set<string>()
  const general = agents.filter((a) => {
    const { role, seat } = assignment(settings, a)
    teams.add(role)
    if (assigned.has(a.id)) return false
    if (seat !== undefined || (role !== 'security' && role !== 'writer')) return true
    home[role].push(a.id)
    return false
  })
  for (const role of ['security', 'writer'] as const) {
    const ids = home[role].sort()
    if (!teams.has(role) && !settings.teamLogos?.[role]) continue
    for (let i = 0; i < Math.max(1, ids.length); i += defaultCapacity) {
      const suffix = i ? ` ${i / defaultCapacity + 1}` : ''
      tables.push({
        id: role + suffix,
        capacity: defaultCapacity,
        team: role,
        name: names[role] + suffix,
        logo: settings.teamLogos?.[role],
        members: ids.slice(i, i + defaultCapacity),
      })
    }
  }
  const desks = planDesks(general, settings)
  return { desks, tables, ids: [...desks, ...tables.flatMap((table) => table.members)] }
}
