import { tableCapacity } from '../people'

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

export type Station = Point & { yaw: number; round: boolean }
export const tableSpacing = 9.4
const chairRadius = 3.14
export function tableSeat(center: Point, slot: number): Station {
  // Fill the far side first, alternating left and right of the centre line.
  const yaw = ((slot % 2 ? -1 : 1) * (Math.floor(slot / 2) + 0.5) * 2 * Math.PI) / tableCapacity
  return {
    x: center.x - chairRadius * Math.sin(yaw),
    z: center.z - chairRadius * Math.cos(yaw),
    yaw,
    round: true,
  }
}

export function layout(count: number, meetings: number, tableSizes: number[] = []) {
  const deskCount = count - tableSizes.reduce((total, n) => total + n, 0)
  const crosswalk = deskCount ? rowZ(Math.max(1, Math.ceil(deskCount / 4) - 1)) + 2.05 : back + 1.55
  const tables = tableSizes.map((size, i) => ({
    x: tableSizes.length === 1 ? 0 : ((i % 2 ? 1 : -1) * tableSpacing) / 2,
    z: crosswalk + (Math.floor(i / 2) + 0.5) * tableSpacing,
    size,
  }))
  const stations: Station[] = Array.from({ length: deskCount }, (_, i) => ({
    ...seat(i),
    yaw: 0,
    round: false,
  }))
  for (const table of tables) {
    for (let i = 0; i < table.size; i++) stations.push(tableSeat(table, i))
  }
  const aisle = crosswalk + Math.ceil(tables.length / 2) * tableSpacing
  const rows = Math.max(1, Math.ceil(count / 12), Math.ceil(meetings / 6))
  return {
    aisle,
    rows,
    end: aisle + sharedDepth * rows - 0.35,
    stations,
    tables,
    deskCount,
    crosswalk,
  }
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
  const { x, z, yaw, round } = room.stations[index]
  const spine = room.tables.length === 1 ? -tableSpacing / 2 : 0
  if (round) {
    const dx = Math.sin(yaw),
      dz = Math.cos(yaw)
    const outside = { x: x - 1.05 * dx, z: z - 1.05 * dz }
    const lane = z + chairRadius * dz - (Math.sign(dz) * tableSpacing) / 2
    return {
      path: [
        { x: spine, z: room.aisle },
        { x: spine, z: lane },
        { x: outside.x, z: lane },
        outside,
        ...(visit
          ? []
          : [
              { x, z: outside.z },
              { x, z },
            ]),
      ],
      yaw,
      seated: !visit,
    }
  }
  const side = x < 0 ? 1 : -1
  const lane = x + (side * column) / 2
  return {
    path: [
      ...(room.tables.length
        ? [
            { x: spine, z: room.aisle },
            { x: spine, z: room.crosswalk },
          ]
        : []),
      { x: lane, z: room.crosswalk },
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
