export const width = 19.6
export const back = -7.25
export const meetingX = -5.6
export const sofas = [1.05, 6.05]
const column = 4.7
const spacing = 4.25
const sharedDepth = 6.9

export type Point = { x: number; z: number }
export type Place = { path: Point[]; yaw: number; seated: boolean; lounge?: 'sofa' | 'stool' }
export const stationary = new Set(['error', 'unknown', 'stale'])

const rowZ = (row: number) => row * spacing - 3.65
export function deskOrder(index: number) {
  // The first seven slots leave the printer bay free. Neighbours in the
  // department order occupy adjacent desks, even at a turn in the row.
  return (
    [1, 0, 4, 5, 6, 2, 3, 7][index] ??
    (Math.floor(index / 4) % 2 ? index : index + 3 - 2 * (index % 4))
  )
}
export function seat(index: number): Point {
  const i = deskOrder(index)
  return { x: ((i % 4) - 1.5) * column, z: rowZ(Math.floor(i / 4)) }
}

export function layout(count: number, meetings: number) {
  const aisle = rowZ(Math.max(1, Math.ceil(count / 4) - 1)) + 2.05
  const rows = Math.max(1, Math.ceil(count / 12), Math.ceil(meetings / 6))
  return { aisle, rows, end: aisle + sharedDepth * rows - 0.35 }
}

export type Layout = ReturnType<typeof layout>
export const zoneStart = (room: Layout, row: number) => room.aisle + sharedDepth * row

// Preserve occupied places even when another agent leaves the sofa.
export function reserve(ids: string[], previous: Map<string, number>, capacity: number) {
  const result = new Map<string, number>()
  for (const id of ids) {
    const spot = previous.get(id)
    if (spot !== undefined && spot < capacity) result.set(id, spot)
  }
  const used = new Set(result.values())
  let free = 0
  for (const id of ids) {
    if (result.has(id)) continue
    while (used.has(free)) free++
    result.set(id, free++)
  }
  return result
}

export function deskPlace(room: Layout, index: number, visit = false): Place {
  const { x, z } = seat(index)
  const side = x < 0 ? 1 : -1
  const lane = x + (side * column) / 2
  return {
    path: [
      { x: lane, z: room.aisle },
      { x: lane, z: z - 0.7 },
      { x: x + 0.24 + (visit ? side * 1.48 : 0), z: z - 0.7 },
    ],
    yaw: visit ? -side * 1.4 : -0.29,
    seated: !visit,
  }
}

export function loungePlace(room: Layout, slot: number): Place {
  const group = Math.floor((slot % 6) / 3)
  const offset = [0, -1, 1][slot % 3]
  const stool = slot % 12 >= 6
  const center = sofas[group]
  const x = center + offset * (stool ? 1.55 : 1.28)
  const z = zoneStart(room, Math.floor(slot / 12)) + (stool ? 5.13 : 1.68)
  const side = center + (offset > 0 ? 2.48 : -2.48)
  const approach = z + (stool ? 0.85 : 1.05)
  return {
    path: [
      { x: side, z: room.aisle },
      { x: side, z: approach },
      { x, z: approach },
      { x, z },
    ],
    yaw: stool ? Math.PI + offset * 0.68 : -offset * 0.16,
    seated: true,
    lounge: stool ? 'stool' : 'sofa',
  }
}

export function meetingPlace(room: Layout, slot: number): Place {
  const side = slot % 2 ? 1 : -1
  const x = meetingX + (Math.floor((slot % 6) / 2) - 1) * 1.62
  const z = zoneStart(room, Math.floor(slot / 6)) + 3.18 + side * 1.4
  const approach = z + side * 0.96
  return {
    path: [
      { x: -2.36, z: room.aisle },
      { x: -2.36, z: approach },
      { x, z: approach },
      { x, z },
    ],
    yaw: side > 0 ? Math.PI : 0,
    seated: true,
  }
}
