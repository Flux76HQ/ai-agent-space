import { expect, it } from 'vitest'
import {
  assignment,
  detectRole,
  emptyWardrobe,
  look,
  matchesProjectPrefix,
  moveMember,
  planDesks,
  planOffice,
  presets,
  wardrobeSchema,
} from './people'
import { deskPlace, layout, seat } from './office/layout'

const names = { security: 'Security', writer: 'Documentatie' }
const projectId = '5542bdea-683b-43c1-a187-467dc2c095bb'
const project = { id: projectId, name: 'DiscVault', members: ['a', 'b'], manager: 'b' }

it('matches complete project prefixes and PjM names, not similar names or membership', () => {
  expect(matchesProjectPrefix({ name: 'DiscVault_coder' }, project)).toBe(true)
  expect(matchesProjectPrefix({ name: 'pjm-discvault' }, project)).toBe(true)
  expect(matchesProjectPrefix({ name: 'DiscVaultPlus-reviewer' }, project)).toBe(false)
  expect(
    matchesProjectPrefix({ name: 'Sam', role: 'DV · Developer' }, { ...project, prefix: 'dv-' }),
  ).toBe(true)
  expect(matchesProjectPrefix({ name: 'a', role: 'Reviewer' }, project)).toBe(false)
})

it('assigns exactly one seat, puts the project manager first, and restores home teams on release', () => {
  const roster = [
    { id: 'a', name: 'writer' },
    { id: 'b', name: 'pjm-discvault' },
    { id: 'c', name: 'security reviewer' },
    { id: 'd', name: 'developer' },
  ]
  const settings = { ...emptyWardrobe, projects: [project] }
  const plan = planOffice(roster, settings, names)
  expect(plan.ids).toEqual(['d', 'b', 'a', 'c'])
  expect(planOffice([...roster].reverse(), settings, names)).toEqual(plan)
  expect(plan.tables.map((t) => t.members)).toEqual([['b', 'a'], ['c'], []])
  expect(planOffice(roster, moveMember(settings, 'a', ''), names).tables[2].members).toEqual(['a'])
  expect(moveMember(settings, 'b', '').projects?.[0].manager).toBeUndefined()
  expect(detectRole(undefined, 'pjm-discvault')).toBe('manager')
})

it('rejects conflicting projects, non-members as managers, remote logos and a ninth colleague', () => {
  const second = { ...project, id: 'b33c3722-c4be-4d2c-804a-009a777183bb', name: 'Marktkraam' }
  for (const projects of [
    [project, second],
    [project, { ...second, members: [], manager: undefined, name: 'discvault' }],
    [{ ...project, manager: 'outside' }],
    [{ ...project, logo: 'https://example.org/logo.png' }],
    [{ ...project, logo: 'data:image/svg+xml;base64,AAAA' }],
    [{ ...project, members: Array.from('abcdefghi') }],
  ])
    expect(wardrobeSchema.safeParse({ ...emptyWardrobe, projects }).success).toBe(false)
  expect(
    wardrobeSchema.safeParse({
      ...emptyWardrobe,
      projects: [{ ...project, members: Array.from('abcdefgh') }],
    }).success,
  ).toBe(true)
})

it('enforces each saved capacity including absent members and legacy eight-seat projects', () => {
  const members = Array.from({ length: 17 }, (_, i) => `person-${i}`)
  const parse = (capacity: number | undefined, n: number) =>
    wardrobeSchema.safeParse({
      ...emptyWardrobe,
      projects: [{ ...project, capacity, members: members.slice(0, n), manager: members[n - 1] }],
    })
  for (const capacity of [undefined, 8, 12, 16]) {
    const n = capacity ?? 8
    const result = parse(capacity, n)
    if (!result.success) throw result.error
    expect(planOffice([], result.data, names).tables[0]).toMatchObject({ capacity: n, members: [] })
    expect(parse(capacity, n + 1).success).toBe(false)
  }
  expect(parse(17, 1).success).toBe(false)
})

it('fits eight inward-facing seats per island and creates overflow home tables without overlaps', () => {
  const roster = Array.from({ length: 18 }, (_, i) => ({ id: String(i), name: 'writer' }))
  const plan = planOffice(roster, emptyWardrobe, names)
  const sizes = plan.tables.map((t) => t.members.length)
  expect(sizes).toEqual([8, 8, 2])
  const room = layout(roster.length, 0, plan.tables)
  for (const [i, station] of room.stations.entries()) {
    const table = room.tables[Math.floor(i / 8)]
    expect(Math.abs(station.x) + 0.9).toBeLessThan(room.width / 2)
    expect(station.z + 0.9).toBeLessThan(room.aisle)
    expect(deskPlace(room, i).path.at(-1)).toEqual({ x: station.x, z: station.z })
    expect(Math.atan2(table.x - station.x, table.z - station.z)).toBeCloseTo(station.yaw)
    for (const other of room.stations.slice(i + 1))
      expect(Math.hypot(other.x - station.x, other.z - station.z)).toBeGreaterThan(2)
  }
})

it('keeps neighbouring desks together across the printer bay and additional rows', () => {
  const room = layout(17, 0)
  const points = room.stations
  expect(new Set(points.map((p) => JSON.stringify(p))).size).toBe(points.length)
  for (const [i, current] of points.entries()) {
    expect(current.z).toBeLessThan(room.aisle)
    if (i > 0)
      expect(Math.hypot(current.x - points[i - 1].x, current.z - points[i - 1].z)).toBeLessThan(5)
  }
})

it('maps technical variants to a role without confusing security and regular reviewers', () => {
  expect(detectRole('Cyber Security Reviewer')).toBe('security')
  expect(detectRole(undefined, 'reviewer-persoonlijk')).toBe('review')
  expect(detectRole('Documentatieagent')).toBe('writer')
  expect(detectRole('Project Manager')).toBe('manager')
  expect(detectRole('Vormgever')).toBe('custom:Vormgever')
  const user = { id: 'one', name: 'reviewer-senior' }
  expect(assignment(emptyWardrobe, user).grade).toBe('senior')
  const data = wardrobeSchema.parse({
    roles: [{ key: 'review', style: presets.writer }],
    members: [{ id: 'one', style: presets.manager }],
  })
  expect(assignment(data, user).style.outfit).toBe('manager')
  expect(assignment(data, { ...user, id: 'two' }).style.outfit).toBe('writer')
  const plain = { ...presets.coder, variation: 'none' as const }
  expect(look('first', plain)).toEqual(look('second', plain))
})

it('seats related profiles together independent of arrival order and reserves fixed desks', () => {
  const team = [
    'reviewer',
    'coder',
    'project-manager',
    'reviewer-senior',
    'coder-persoonlijk',
    'coördinator',
    'writer',
  ].map((name) => ({ name, id: name }))
  const order = planDesks(team, emptyWardrobe)
  expect(planDesks([...team].reverse(), emptyWardrobe)).toEqual(order)
  for (const [one, two] of [
    ['coder', 'coder-persoonlijk'],
    ['reviewer', 'reviewer-senior'],
    ['coördinator', 'project-manager'],
  ]) {
    const a = seat(order.indexOf(one)),
      b = seat(order.indexOf(two))
    expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeLessThan(5)
  }
  const locked = planDesks(team, { roles: [], members: [{ id: 'writer', seat: 0 }] })
  expect(locked[0]).toBe('writer')
  expect(new Set(locked).size).toBe(team.length)
  expect(
    wardrobeSchema.safeParse({
      roles: [],
      members: [
        { id: 'one', seat: 0 },
        { id: 'two', seat: 0 },
      ],
    }).success,
  ).toBe(false)
})
