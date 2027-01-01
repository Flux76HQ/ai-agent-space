import type { Table } from '../people'

export const meetingWidth = 8.4
export const loungeWidth = 12
const moduleWidth = meetingWidth + loungeWidth
export const back = -7.25
export const meetingX = -5.6
export const sofas = [0.74, 6.36]
const column = 4.7
const spacing = 4.25
export const sharedDepth = 7
export const hallWidth = 2.4

export type Point = { x: number; z: number }
export type Place = { path: Point[]; yaw: number; seated: boolean; lounge?: 'sofa' | 'stool' }
export const stationary = new Set(['error', 'unknown', 'stale'])

const rowZ = (row: number) => row * spacing - 3.65
export function deskOrder(index: number, columns = 4) {
  if (columns !== 4) {
    const row = Math.floor(index / columns)
    return row % 2 ? row * columns + columns - 1 - (index % columns) : index
  }
  // The first seven slots leave the printer bay free. Neighbours in the
  // department order occupy adjacent desks, even at a turn in the row.
  return (
    [1, 0, 4, 5, 6, 2, 3, 7][index] ??
    (Math.floor(index / 4) % 2 ? index : index + 3 - 2 * (index % 4))
  )
}
export function seat(index: number, columns = 4): Point {
  const i = deskOrder(index, columns)
  return { x: ((i % columns) - (columns - 1) / 2) * column, z: rowZ(Math.floor(i / columns)) }
}

type Island = Point & {
  capacity: Table['capacity']
  radius: number
  size: number
  halfDepth: number
}
export type Station = Point & { yaw: number; round: boolean; island?: Island }
export function tableSeat(center: Island, slot: number): Station {
  // Fill the far side first, alternating left and right of the centre line.
  const yaw = ((slot % 2 ? -1 : 1) * (Math.floor(slot / 2) + 0.5) * 2 * Math.PI) / center.capacity
  return {
    x: center.x - center.radius * Math.sin(yaw),
    z: center.z - center.radius * Math.cos(yaw),
    yaw,
    round: true,
    island: center,
  }
}

export function layout(
  count: number,
  meetings: number,
  projects: Pick<Table, 'capacity' | 'members'>[] = [],
) {
  const deskCount = count - projects.reduce((total, table) => total + table.members.length, 0)
  const loungeCount = Math.max(1, Math.ceil(count / 12))
  const meetingCount = Math.max(loungeCount, Math.ceil(meetings / 6))
  const across = Math.ceil(Math.sqrt(loungeCount / 2))
  const wingWidth = across * moduleWidth + hallWidth
  // Keep the laptop and chair spacing independent of occupancy, including empty tables.
  const tables: Island[] = projects.map(({ members, capacity }) => ({
    size: members.length,
    capacity,
    radius: 3.14 + (capacity - 8) * 0.375,
    x: 0,
    z: 0,
    halfDepth: 0,
  }))
  const pitch = (table: Island) => 2 * (table.radius + 1.56)
  const area = deskCount * spacing * column + tables.reduce((sum, t) => sum + pitch(t) ** 2, 0)
  const targetWidth = Math.max(19.6, Math.sqrt(area + loungeCount * 105))
  const deskColumns = deskCount <= 7 ? 4 : Math.max(4, 2 * Math.round(targetWidth / (2 * column)))
  const deskRows = Math.max(deskColumns === 4 ? 2 : 1, Math.ceil(deskCount / deskColumns))
  const crosswalk = deskCount ? rowZ(deskRows - 1) + 2.05 : back + 1.8
  // A continuous north-south aisle runs between the two central columns.
  const columns = tables.length
    ? Math.max(
        1,
        Math.min(
          tables.length,
          Math.round((targetWidth * tables.length) / tables.reduce((sum, t) => sum + pitch(t), 0)),
        ),
      )
    : 1
  const widths = Array<number>(columns).fill(0)
  tables.forEach((t, i) => {
    widths[i % columns] = Math.max(widths[i % columns], pitch(t))
  })
  const span = widths.reduce((sum, w) => sum + w, 0)
  const width = Math.max(deskColumns * column, span) + 0.8
  const spine = widths.slice(0, Math.floor(columns / 2)).reduce((sum, w) => sum + w, -span / 2)
  let aisle = crosswalk
  for (let first = 0; first < tables.length; first += columns) {
    const row = tables.slice(first, first + columns)
    const halfDepth = Math.max(...row.map(pitch)) / 2
    let edge = -span / 2
    row.forEach((table, i) => {
      table.x = edge + widths[i] / 2
      table.z = aisle + halfDepth
      table.halfDepth = halfDepth
      edge += widths[i]
    })
    aisle += halfDepth * 2
  }
  const stations: Station[] = Array.from({ length: deskCount }, (_, i) => ({
    ...seat(i, deskColumns),
    yaw: 0,
    round: false,
  }))
  for (const table of tables) {
    for (let i = 0; i < table.size; i++) stations.push(tableSeat(table, i))
  }
  const divider = (meetingWidth - moduleWidth / 2) * across
  const workEnd = aisle + 1.15
  const hallStart = workEnd + 2.4
  const tiers = Math.ceil(meetingCount / across)
  return {
    aisle,
    width,
    deskColumns,
    spine,
    across,
    divider,
    workEnd,
    hallStart,
    wingWidth,
    meetingCount,
    loungeCount,
    tiers,
    end: hallStart + (sharedDepth + hallWidth) * tiers,
    stations,
    tables,
    deskCount,
    crosswalk,
  }
}

export type Layout = ReturnType<typeof layout>
export const zoneStart = (room: Layout, index: number) =>
  room.hallStart + hallWidth + (sharedDepth + hallWidth) * Math.floor(index / room.across)
export const meetingOffset = (room: Layout, index: number) =>
  room.divider - hallWidth / 2 - meetingWidth / 2 - meetingX - (index % room.across) * meetingWidth
export const loungeOffset = (room: Layout, index: number) =>
  room.divider + hallWidth / 2 + 2.45 + (index % room.across) * loungeWidth
export const meetingDoor = (room: Layout, index: number) => meetingOffset(room, index) - 2.42
export const loungeDoor = (room: Layout, index: number) => loungeOffset(room, index) + 3.55

function corridor(room: Layout, index: number, door: number) {
  const z = zoneStart(room, index) - hallWidth / 2
  return [
    { x: room.divider, z: room.aisle },
    { x: room.divider, z },
    { x: door, z },
  ]
}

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
  const { x, z, yaw, island } = room.stations[index]
  const { spine } = room
  if (island) {
    const dx = Math.sin(yaw),
      dz = Math.cos(yaw)
    const outside = { x: x - 1.05 * dx, z: z - 1.05 * dz }
    const lane = island.z - Math.sign(dz) * island.halfDepth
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
  const index = Math.floor(slot / 12)
  const group = Math.floor((slot % 6) / 3)
  const offset = [0, -1, 1][slot % 3]
  const stool = slot % 12 >= 6
  const center = loungeOffset(room, index) + sofas[group]
  const x = center + offset * (stool ? 1.55 : 1.28)
  const z = zoneStart(room, index) + (stool ? 5.13 : 1.68)
  const side = loungeDoor(room, index)
  const approach = z + (stool ? 0.85 : 1.05)
  return {
    path: [...corridor(room, index, side), { x: side, z: approach }, { x, z: approach }, { x, z }],
    yaw: stool ? Math.PI + offset * 0.68 : -offset * 0.16,
    seated: true,
    lounge: stool ? 'stool' : 'sofa',
  }
}

export function meetingPlace(room: Layout, slot: number): Place {
  const index = Math.floor(slot / 6)
  const side = slot % 2 ? 1 : -1
  const x = meetingOffset(room, index) + meetingX + (Math.floor((slot % 6) / 2) - 1) * 1.62
  const z = zoneStart(room, index) + 3.18 + side * 1.4
  const door = meetingDoor(room, index)
  const approach = z + side * 0.96
  return {
    path: [...corridor(room, index, door), { x: door, z: approach }, { x, z: approach }, { x, z }],
    yaw: side > 0 ? Math.PI : 0,
    seated: true,
  }
}
