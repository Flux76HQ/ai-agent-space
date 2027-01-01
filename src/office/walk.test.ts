import { expect, it } from 'vitest'
import {
  deskPlace,
  layout,
  loungePlace,
  meetingPlace,
  reserve,
  seat,
  width,
  type Place,
} from './layout'
import { Walker } from './walk'

it('keeps a separate seat for every resting agent, including overflow and mid-break arrivals', () => {
  const room = layout(19, 0)
  const ids = Array.from({ length: 19 }, (_, i) => `agent-${i}`)
  const full = reserve(ids, new Map(), room.rows * 12)
  const seats = Array.from(full.values(), (slot) => loungePlace(room, slot).path.at(-1)!)
  for (const [index, p] of seats.entries()) {
    expect(Math.abs(p.x)).toBeLessThan(width / 2)
    expect(p.z).toBeGreaterThan(room.aisle)
    expect(p.z).toBeLessThan(room.end)
    for (const other of seats.slice(index + 1))
      expect(Math.hypot(other.x - p.x, other.z - p.z)).toBeGreaterThan(1.1)
  }
  const changed = reserve(['new', ids[1], ids[2], ids[6]], full, room.rows * 12)
  expect(changed.get('new')).toBe(full.get(ids[0]))
  for (const id of [ids[1], ids[2], ids[6]]) expect(changed.get(id)).toBe(full.get(id))
})

it('walks via the aisles to meetings, breaks and handoffs, then returns to work', () => {
  const room = layout(12, 6)
  const home = deskPlace(room, 2)
  const walker = new Walker(home)
  function walk(destination: Place) {
    let steps = 0
    for (let frame = 0; frame < 1000; frame++) {
      const { x, z } = walker.position
      walker.advance(destination, 1 / 60, false)
      const dx = walker.position.x - x,
        dz = walker.position.z - z
      expect(Math.hypot(dx, dz)).toBeLessThan(0.06)
      expect(dx === 0 || dz === 0).toBe(true)
      if (walker.moving) steps++
      else if (walker.seated === Number(destination.seated)) break
    }
    expect(steps).toBeGreaterThan(20)
    expect(walker.position).toEqual(destination.path.at(-1))
    expect(walker.seated).toBe(Number(destination.seated))
  }
  walk(meetingPlace(room, 1))
  walk(loungePlace(room, 4))
  expect(walker.lounge).toBe('sofa')
  walk(loungePlace(room, 7))
  expect(walker.lounge).toBe('stool')
  walk(deskPlace(room, 5, true))
  walk(home)
  expect(walker.lounge).toBeUndefined()
  expect(walker.stride).toBeGreaterThan(0)
})

it('reverses mid-route without snapping and skips movement with reduced motion', () => {
  const room = layout(7, 0)
  const home = deskPlace(room, 0)
  const walker = new Walker(home)
  const rest = loungePlace(room, 5)
  for (let i = 0; i < 45; i++) walker.advance(rest, 0.05, false)
  const { x, z } = walker.position
  expect(walker.moving).toBe(true)
  walker.advance(home, 0.05, false)
  expect(Math.hypot(walker.position.x - x, walker.position.z - z)).toBeLessThan(0.16)
  for (let i = 0; i < 120; i++) walker.advance(home, 0.05, false)
  expect(walker.position).toEqual(home.path.at(-1))
  walker.advance(rest, 0.05, true)
  expect(walker.moving).toBe(false)
  expect(walker.position).toEqual(rest.path.at(-1))
})

it('keeps the shared floor clear of desks as more rows open', () => {
  for (const n of [1, 7, 8, 9, 12, 13, 30]) {
    const room = layout(n, n)
    for (let i = 0; i < n; i++) {
      expect(seat(i).z + 1.5).toBeLessThan(room.aisle)
      const meeting = meetingPlace(room, i).path.at(-1)!
      expect(meeting.z).toBeGreaterThan(room.aisle)
      expect(meeting.z).toBeLessThan(room.end)
    }
  }
})

it('routes handoffs and breaks around occupied round tables', () => {
  const room = layout(18, 0, [8, 8])
  const home = deskPlace(room, 2)
  const walker = new Walker(home)
  for (const place of [deskPlace(room, 16, true), loungePlace(room, 0), deskPlace(room, 0), home]) {
    for (let i = 0; i < 2000; i++) {
      walker.advance(place, 1 / 30, false)
      for (const table of room.tables) {
        if (Math.hypot(walker.position.x - table.x, walker.position.z - table.z) < 2.95)
          throw Error('Walked through a shared table')
      }
      const end = place.path.at(-1)!
      if (
        walker.position.x === end.x &&
        walker.position.z === end.z &&
        walker.seated === Number(place.seated)
      )
        break
    }
    expect(walker.position).toEqual(place.path.at(-1))
  }
})
