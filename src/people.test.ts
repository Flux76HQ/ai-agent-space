import { expect, it } from 'vitest'
import {
  assignment,
  detectRole,
  emptyWardrobe,
  look,
  planDesks,
  presets,
  wardrobeSchema,
} from './people'
import { layout, seat } from './office/layout'

it('keeps neighbouring desks together across the printer bay and additional rows', () => {
  const room = layout(17, 0)
  const points = Array.from({ length: 17 }, (_, i) => seat(i))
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
