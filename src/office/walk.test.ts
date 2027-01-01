import { expect, it } from 'vitest'
import {
  back,
  deskPlace,
  layout,
  loungePlace,
  meetingPlace,
  reserve,
  hallWidth,
  loungeDoor,
  meetingDoor,
  zoneStart,
  tableSeat,
  type Place,
} from './layout'
import { Walker } from './walk'

it('keeps a separate seat for every resting agent, including overflow and mid-break arrivals', () => {
  const room = layout(19, 0)
  const ids = Array.from({ length: 19 }, (_, i) => `agent-${i}`)
  const full = reserve(ids, new Map(), room.loungeCount * 12)
  const seats = Array.from(full.values(), (slot) => loungePlace(room, slot).path.at(-1)!)
  for (const [index, p] of seats.entries()) {
    expect(Math.abs(p.x)).toBeLessThan(room.wingWidth / 2)
    expect(p.z).toBeGreaterThan(room.aisle)
    expect(p.z).toBeLessThan(room.end)
    for (const other of seats.slice(index + 1))
      expect(Math.hypot(other.x - p.x, other.z - p.z)).toBeGreaterThan(1.1)
  }
  const changed = reserve(['new', ids[1], ids[2], ids[6]], full, room.loungeCount * 12)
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
      if (Math.hypot(dx, dz) >= 0.06 || (dx !== 0 && dz !== 0))
        throw Error('Skipped a step or cut across an aisle')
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
      expect(room.stations[i].z + 1.5).toBeLessThan(room.aisle)
      const meeting = meetingPlace(room, i).path.at(-1)!
      expect(meeting.z).toBeGreaterThan(room.aisle)
      expect(meeting.z).toBeLessThan(room.end)
    }
  }
})

const fullTable = (capacity: 8 | 12 | 16) => ({
  capacity,
  members: Array.from({ length: capacity }, (_, i) => String(i)),
})

const distanceToInterval = (value: number, a: number, b: number) =>
  Math.max(0, Math.min(a, b) - value, value - Math.max(a, b))

it('fits mixed-size islands, desks and every chair on a compact floor', () => {
  for (const room of [
    layout(32, 0, [fullTable(16), fullTable(16)]),
    layout(40, 0, [fullTable(16), fullTable(12), fullTable(8)]),
    layout(
      40,
      0,
      Array.from({ length: 5 }, () => fullTable(8)),
    ),
    layout(40, 0),
    layout(
      32,
      0,
      Array.from({ length: 32 }, () => ({ capacity: 8 as const, members: ['a'] })),
    ),
  ]) {
    const ratio = Math.max(room.width, room.wingWidth) / (room.end - back)
    expect(ratio).toBeGreaterThan(0.7)
    expect(ratio).toBeLessThan(1.4)
    const seats = room.tables.flatMap((table) =>
      Array.from({ length: table.capacity }, (_, i) => tableSeat(table, i)),
    )
    for (const [index, seat] of seats.entries()) {
      expect(Math.abs(seat.x) + 1).toBeLessThan(room.width / 2)
      expect(seat.z - 1).toBeGreaterThan(room.crosswalk)
      expect(seat.z + 1).toBeLessThan(room.aisle)
      for (const other of seats.slice(index + 1)) {
        if (Math.hypot(seat.x - other.x, seat.z - other.z) < 2) throw Error('Overlapping seats')
      }
    }
    for (const i of room.stations.keys()) {
      const path = deskPlace(room, i).path
      for (const [j, p] of path.entries()) {
        const prev = path[j - 1] ?? p
        for (const table of room.tables) {
          const dx = distanceToInterval(table.x, prev.x, p.x)
          const dz = distanceToInterval(table.z, prev.z, p.z)
          if (Math.hypot(dx, dz) < table.radius - 0.01) throw Error('Path crosses a table')
        }
      }
    }
  }
})

it('routes every break and meeting through the connecting hall and a room doorway', () => {
  const room = layout(40, 40, [fullTable(16), fullTable(12)])
  for (let i = 0; i < 40; i++) {
    for (const [place, perRoom, door] of [
      [loungePlace, 12, loungeDoor],
      [meetingPlace, 6, meetingDoor],
    ] as const) {
      const index = Math.floor(i / perRoom)
      const { path } = place(room, i)
      const start = zoneStart(room, index)
      expect(path[0]).toEqual({ x: room.divider, z: room.aisle })
      expect(path[1]).toEqual({ x: room.divider, z: start - hallWidth / 2 })
      expect(path[1].z).toBeGreaterThan(room.workEnd)
      expect(path[2].x).toBe(door(room, index))
      expect(path[3].x).toBe(door(room, index))
      expect(path[3].z).toBeGreaterThan(start)
      expect(Math.abs(path.at(-1)!.x)).toBeLessThan(room.wingWidth / 2)
      expect(path.at(-1)!.z).toBeLessThan(room.end)
    }
  }
})

it('routes handoffs and breaks around occupied round tables', () => {
  const room = layout(18, 0, [fullTable(8), fullTable(8)])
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
