import { Kit } from './kit'
import type { Look } from '../people'
import {
  back,
  hallWidth,
  loungeDoor,
  loungeOffset,
  loungePlace,
  loungeWidth,
  meetingDoor,
  meetingOffset,
  meetingPlace,
  meetingWidth,
  meetingX,
  seat,
  sharedDepth,
  tableSeat,
  sofas,
  zoneStart,
  type Layout,
} from './layout'

const oak = '#ab6943',
  light = '#e4aa6e',
  dark = '#3a3033',
  cream = '#fff1d9',
  leaf = '#448354'
const books = ['#cf6540', '#faf1da', '#427775', '#eeb343', '#743f45', '#84a9aa']
const brass = '#bd8243'

function plant(k: Kit, x: number, y: number, z: number, s: number, color = cream) {
  k.add('pot', color, x, y + 0.36 * s, z, 0.93 * s, 0.76 * s, 0.93 * s)
  k.add('rod', color, x, y + 0.71 * s, z, 0.99 * s, 0.16 * s, 0.99 * s)
  k.add('rod', '#674635', x, y + 0.8 * s, z, 0.84 * s, 0.03 * s, 0.84 * s)
  k.add('rod', '#326743', x, y + 1.35 * s, z, 0.088 * s, 1.26 * s, 0.088 * s)
  for (let i = 0; i < 14; i++) {
    const a = i * 2.4,
      h = 0.94 + i * 0.077,
      r = 0.49 - i * 0.016
    const dx = Math.sin(a) * r * s,
      dz = Math.cos(a) * r * s
    k.add(
      'leaf',
      [leaf, '#72a946', '#246551', '#619448'][i % 4],
      x + dx,
      y + h * s,
      z + dz,
      0.457 * s,
      0.132 * s,
      2.28 * r * s,
      -0.23,
      a,
      0.21,
    )
    k.add(
      'box',
      '#9abb61',
      x + dx * 0.86,
      y + (h + 0.053) * s,
      z + dz * 0.86,
      0.018 * s,
      0.014 * s,
      1.35 * r * s,
      -0.23,
      a,
    )
  }
}
function mug(k: Kit, x: number, y: number, z: number, c: string) {
  k.add('rod', c, x, y + 0.14, z, 0.245, 0.28, 0.245)
  k.add('rod', cream, x, y + 0.279, z, 0.25, 0.025, 0.25)
  k.add('rod', dark, x, y + 0.291, z, 0.206, 0.012, 0.206)
  k.add('ring', c, x + 0.13, y + 0.15, z, 0.19, 0.19, 0.27)
}

function rugTrim(k: Kit, x: number, z: number, w: number, d: number, color: string) {
  for (const sign of [-1, 1]) {
    for (let i = -4; i <= 4; i++) {
      k.add(
        'box',
        color,
        x + i * w * 0.101,
        0.107,
        z + sign * (d / 2 - 0.36),
        0.14,
        0.008,
        0.14,
        0,
        Math.PI / 4,
      )
      for (const offset of [-0.09, 0, 0.09]) {
        k.add(
          'box',
          color,
          x + i * w * 0.101 + offset,
          0.041,
          z + sign * d * 0.5,
          0.048,
          0.046,
          0.23,
        )
      }
    }
  }
}

function casterChair(k: Kit, x: number, z: number, side: number, cloth: string) {
  k.add('rod', '#525464', x, 0.43, z, 0.141, 0.57, 0.141)
  for (let i = 0; i < 5; i++) {
    const a = i * Math.PI * 0.4
    const dx = Math.sin(a),
      dz = Math.cos(a)
    k.add('box', '#515365', x + 0.24 * dx, 0.224, z + 0.24 * dz, 0.069, 0.074, 0.52, 0, a)
    k.add('ball', '#2a2a31', x + 0.46 * dx, 0.16, z + 0.46 * dz, 0.155, 0.168, 0.15)
  }
  k.add('pod', dark, x, 0.603, z, 1.03, 0.152, 0.982)
  k.add('pod', cloth, x, 0.74, z, 1.06, 0.221, 1)
  k.add('pod', dark, x, 1.14, z + side * 0.482, 1.045, 0.979, 0.2, side * 0.12)
  k.add('pod', cloth, x, 1.155, z + side * 0.403, 0.981, 0.92, 0.226, side * 0.12)
  k.add('pod', '#6d777e', x, 1.46, z + side * 0.611, 0.45, 0.078, 0.034)
  for (const sign of [-1, 1]) {
    k.add('rod', dark, x + sign * 0.495, 0.87, z, 0.064, 0.476, 0.064)
    k.add('pod', cloth, x + sign * 0.495, 1.085, z, 0.143, 0.093, 0.56)
  }
}

function lounge(k: Kit, room: Layout, row: number) {
  const start = zoneStart(room, row)
  const offset = loungeOffset(room, row)
  k.origin.set(offset, 0, 0)
  sofas.forEach((x, i) => {
    const slot = row * 12 + i * 3
    const z = loungePlace(room, slot).path.at(-1)!.z
    const frame = i ? '#a9533e' : '#35675e'
    const cloth = i ? '#ee9864' : '#73b09a'
    k.add('soft', i ? '#91b1b3' : '#edbc77', x, 0.036, start + 3.32, 4.74, 0.07, 5.33)
    k.add('soft', cream, x, 0.078, start + 3.32, 4.5, 0.022, 5.09)
    k.add('soft', i ? '#abcccb' : '#ffdaa0', x, 0.094, start + 3.32, 4.39, 0.018, 4.98)
    rugTrim(k, x, start + 3.32, 4.74, 5.33, i ? '#ecf2de' : '#bc7845')
    for (const side of [-1, 1]) {
      k.add('soft', dark, x + side * 1.64, 0.29, z, 0.18, 0.38, 0.9)
      k.add('soft', frame, x + side * 2, 0.76, z, 0.28, 0.98, 1.47)
      k.add('pod', cloth, x + side * 2, 1.22, z, 0.35, 0.246, 1.54)
    }
    k.add('soft', frame, x, 0.51, z, 4.05, 0.39, 1.42)
    k.add('soft', frame, x, 1.12, z - 0.63, 4.18, 1.38, 0.39, -0.1)
    for (let n = 0; n < 3; n++) {
      const cushion = loungePlace(room, slot + n).path.at(-1)!
      const stool = loungePlace(room, slot + n + 6).path.at(-1)!
      cushion.x -= offset
      stool.x -= offset
      k.add('pod', cloth, cushion.x, 0.74, z, 1.25, 0.335, 1.33)
      k.add('pod', cloth, cushion.x, 1.31, z - 0.53, 1.25, 1.1, 0.41, -0.1)
      for (const sign of [-1, 1]) {
        k.add('ball', frame, cushion.x + 0.26 * sign, 1.335, z - 0.335, 0.088, 0.088, 0.056)
      }
      k.add('rod', dark, stool.x, 0.176, stool.z, 0.8, 0.14, 0.8)
      k.add('rod', frame, stool.x, 0.45, stool.z, 1, 0.56, 1)
      k.add('rod', brass, stool.x, 0.26, stool.z, 1.012, 0.041, 1.012)
      k.add('rod', n === 0 ? '#f3b04e' : cloth, stool.x, 0.739, stool.z, 1.01, 0.112, 1.01)
      k.add('ball', n === 0 ? '#f3b04e' : cloth, stool.x, 0.79, stool.z, 1.01, 0.185, 1.01)
    }
    const table = z + 2.02
    for (const dx of [-0.69, 0.69]) {
      k.add('rod', oak, x + dx, 0.36, table, 0.33, 0.58, 0.67)
    }
    k.add('rod', oak, x, 0.597, table, 2.38, 0.062, 1.2)
    k.add('rod', light, x, 0.68, table, 2.4, 0.16, 1.22)
    plant(k, x, 0.76, table, 0.33, cream)
    mug(k, x + 0.67, 0.76, table, cream)
    k.add('box', books[i * 2], x - 0.6, 0.815, table, 0.58, 0.1, 0.41, 0, 0.16)
    k.add('box', cream, x - 0.6, 0.88, table, 0.53, 0.035, 0.37, 0, 0.16)
  })
  plant(k, 9.13, 0, start + 1.65, 0.84)
  k.add('rod', dark, 9.18, 0.12, start + 4.4, 0.68, 0.16, 0.68)
  k.add('rod', oak, 9.18, 1.42, start + 4.4, 0.09, 2.71, 0.09)
  k.add('rod', brass, 9.18, 3.069, start + 4.4, 0.11, 0.15, 0.11)
  k.add('rod', brass, 9.18, 2.39, start + 4.4, 0.97, 0.044, 0.97)
  k.origin.set(0, 0, 0)
  k.place(coffeeBar(), offset - 2.41, start + 3.95, Math.PI / 2)
}

function conference(k: Kit, room: Layout, row: number) {
  const offset = meetingOffset(room, row)
  k.origin.set(offset, 0, 0)
  const x = meetingX,
    z = zoneStart(room, row) + 3.18
  k.add('soft', '#b87654', x, 0.034, z, 5.98, 0.06, 5.42)
  k.add('soft', '#e8ab7d', x, 0.075, z, 5.76, 0.04, 5.19)
  rugTrim(k, x, z, 5.98, 5.42, '#fef1cf')
  for (const side of [-1, 1]) {
    k.add('soft', '#965434', x + side * 1.58, 0.58, z, 0.24, 1, 1.13)
    k.add('soft', dark, x + side * 1.58, 0.15, z, 0.57, 0.11, 1.23)
  }
  k.add('soft', oak, x, 1.04, z, 5.07, 0.22, 1.92)
  k.add('soft', '#ffdfa9', x, 1.16, z, 5.11, 0.1, 1.96)
  k.add('rod', '#37465a', x, 1.25, z, 0.56, 0.1, 0.56)
  k.add('rod', '#98d6d2', x, 1.31, z, 0.25, 0.03, 0.25)
  for (let i = 0; i < 6; i++) {
    const place = meetingPlace(room, row * 6 + i)
    const pos = place.path.at(-1)!
    pos.x -= offset
    const side = i % 2 ? 1 : -1
    casterChair(k, pos.x, pos.z, side, '#497e78')
    if (i % 3 === 0) {
      k.add('box', '#617279', pos.x, 1.24, z + side * 0.53, 0.94, 0.06, 0.54)
      k.add('soft', '#445668', pos.x, 1.54, z + side * 0.29, 0.94, 0.64, 0.06, side * 0.19)
      k.add('box', '#87b1c2', pos.x, 1.54, z + side * 0.33, 0.82, 0.52, 0.026, side * 0.19)
      k.add(
        'rod',
        cream,
        pos.x,
        1.54,
        z + side * 0.245,
        0.101,
        0.032,
        0.101,
        Math.PI / 2 + side * 0.19,
      )
    } else {
      k.add('box', cream, pos.x, 1.24, z + side * 0.62, 0.54, 0.045, 0.41, 0, side * 0.15)
      k.add('box', books[i], pos.x, 1.28, z + side * 0.63, 0.36, 0.04, 0.04, 0, side * 0.54)
    }
    if (i % 2 === 1) mug(k, pos.x + 0.45, 1.21, z + side * 0.41, cream)
  }
  // Freestanding planning board facing the meeting table.
  for (const side of [-1, 1]) {
    k.add('box', oak, -8.86, 1.39, z + side * 1.16, 0.09, 2.78, 0.11)
    k.add('box', dark, -8.86, 0.13, z + side * 1.16, 0.77, 0.15, 0.17)
  }
  k.add('soft', dark, -8.86, 1.99, z, 0.18, 1.92, 3.19)
  k.add('box', '#fffbef', -8.75, 1.99, z, 0.055, 1.72, 2.99)
  for (let i = 0; i < 3; i++) {
    const column = z + (i - 1) * 0.9
    k.add('box', '#658986', -8.71, 2.58, column, 0.03, 0.08, 0.62)
    for (let n = 0; n <= i; n++)
      k.add(
        'box',
        books[(i + n + 2) % 6],
        -8.71,
        2.25 - 0.4 * n,
        column,
        0.03,
        0.29,
        0.45,
        0.12 * (i - 1),
      )
  }
  plant(k, -8.67, 0, z + 2.47, 0.83)
  k.origin.set(0, 0, 0)
}

function desk(k: Kit, i: number, look: Look, room: Layout) {
  const { x, z } = room.stations[i]
  k.origin.set(x, 0, z)
  const tone = {
    management: '#ecc28b',
    content: '#d7a593',
    development: '#a2bfdf',
    quality: '#a6c6b3',
    general: '#bcc2cb',
  }[look.department]
  k.add('soft', tone, 0, 0.033, 0, 3.77, 0.055, 2.93)
  k.add('soft', '#f7dfb5', 0, 0.064, 0, 3.54, 0.012, 2.7)
  k.add('soft', tone, 0, 0.075, 0, 3.46, 0.013, 2.62)
  for (const side of [-1, 1]) {
    k.add('soft', cream, side * 1.16, 0.53, 0.4, 0.18, 0.95, 0.86)
    k.add('box', oak, side * 1.16, 0.14, 0.4, 0.25, 0.13, 1.02)
  }
  k.add('soft', '#fff3db', 0.92, 0.55, 0.44, 0.68, 0.9, 0.85)
  for (let n = 0; n < 3; n++) {
    k.add('soft', '#e3bc90', 0.92, 0.28 + 0.28 * n, 0.874, 0.62, 0.245, 0.045)
    k.add('box', oak, 0.92, 0.32 + 0.28 * n, 0.907, 0.18, 0.045, 0.03)
  }
  k.add('soft', oak, 0, 1, 0.4, 2.96, 0.16, 1.18)
  k.add(
    'soft',
    look.desk === 'oak' ? '#ce8d5a' : '#f3ca91',
    0,
    1.086,
    0.4,
    look.desk === 'oak' ? 3.27 : 2.99,
    0.092,
    1.19,
  )
  k.add('soft', look.paint, 0, 1.006, 1, 2.67, 0.063, 0.03)
  k.add('soft', '#44635f', -0.02, 1.144, 0.38, 1.62, 0.032, 0.72)
  k.add('soft', dark, -0.56, 1.18, 0.68, 0.51, 0.06, 0.32)
  k.add('rod', dark, -0.56, 1.39, 0.68, 0.085, 0.4, 0.085)
  k.add('soft', '#2f323d', -0.56, 1.68, 0.65, 1.23, 0.8, 0.12, -0.12)
  k.add('soft', '#596271', 0.131, 1.17, 0.192, 1.016, 0.058, 0.32)
  for (let r = 0; r < 3; r++)
    for (let j = 0; j < 11; j++) {
      k.add(
        'box',
        r === 0 && j === 0 ? '#ef8051' : cream,
        j * 0.086 - 0.295,
        1.212,
        0.101 + r * 0.09,
        0.074,
        0.034,
        0.069,
      )
    }
  k.add('ball', '#e8e4de', 0.74, 1.211, 0.214, 0.182, 0.137, 0.268)
  mug(k, 1.057, 1.13, 0.19, i % 2 ? '#f08c47' : cream)
  plant(k, -1.282, 1.13, 0.171, 0.282, i % 2 ? '#f2a336' : '#e17455')
  if (look.desk === 'technical' || look.desk === 'inspection') {
    const tall = look.desk === 'inspection'
    const w = tall ? 0.56 : 0.896,
      h = tall ? 1.023 : 0.62
    k.add('rod', dark, 0.567, 1.363, 0.615, 0.073, 0.419, 0.073)
    k.add('soft', graphiteDesk, 0.557, 1.667, 0.615, w, h, 0.106, -0.12, -0.17)
    k.add('soft', '#172e3b', 0.548, 1.675, 0.673, w - 0.078, h - 0.07, 0.019, -0.12, -0.17)
    k.add('rod', look.accent, 0.568, 1.667, 0.71, 0.132, 0.02, 0.132, Math.PI / 2)
  } else {
    k.add('soft', look.paint, 0.766, 1.18, 0.78, 0.56, 0.08, 0.33, 0, -0.17)
    k.add('soft', cream, 0.766, 1.234, 0.78, 0.51, 0.03, 0.32, 0, -0.17)
    k.add('rod', dark, 0.799, 1.27, 0.793, 0.037, 0.37, 0.037, Math.PI / 2, 0.28, Math.PI / 2)
    if (look.desk === 'library')
      for (let n = 0; n < 4; n++)
        k.add('soft', books[n], 0.177 + n * 0.074, 1.34, 0.77, 0.067, 0.436 - n * 0.035, 0.269)
    if (look.desk === 'oak') k.add('soft', brass, -0.071, 1.197, 0.93, 0.514, 0.135, 0.091)
  }
  casterChair(k, 0.24, -0.69, -1, '#3d5361')
  k.add('rod', dark, 1.28, 1.19, 0.73, 0.28, 0.09, 0.28)
  k.add('rod', brass, 1.28, 1.225, 0.73, 0.203, 0.04, 0.203)
  k.add('rod', dark, 1.28, 1.58, 0.73, 0.05, 0.77, 0.05)
  k.add('rod', brass, 1.28, 1.875, 0.73, 0.116, 0.18, 0.116)
  k.add('pot', dark, 1.28, 1.99, 0.73, 0.32, 0.19, 0.32)
  k.origin.set(0, 0, 0)
}

export function lamps(room: Layout, night: boolean) {
  const k = new Kit()
  for (let i = 0; i < room.loungeCount; i++) {
    k.add(
      'pot',
      night ? '#ffdc99' : '#efd098',
      loungeOffset(room, i) + 9.18,
      2.72,
      zoneStart(room, i) + 4.4,
      0.955,
      0.65,
      0.955,
      Math.PI,
    )
  }
  return k
}

const graphiteDesk = '#2f323d'
const alloyKeys = '#adb9be'
function projectIsland(k: Kit, table: Layout['tables'][number], members: Look[], index: number) {
  const accent = ['#29756c', '#a65344', '#435d83', '#955473'][index % 4]
  k.origin.set(table.x, 0, table.z)
  const top = 2 * table.radius - 1.16
  const disc = (color: string, y: number, h: number, d: number) =>
    k.add('round', color, 0, y, 0, d, h, d)
  disc(accent, 0.03, 0.06, top + 2.73)
  disc(cream, 0.064, 0.016, top + 2.52)
  disc('#d9c5a8', 0.079, 0.016, top + 2.42)
  disc(dark, 0.15, 0.16, top - 2.72)
  disc(accent, 0.6, 0.86, top - 3.58)
  disc(oak, 1.01, 0.2, top)
  disc(brass, 1.09, 0.04, top + 0.04)
  disc('#efc28c', 1.13, 0.07, top)
  disc(accent, 1.18, 0.04, top - 3.18)
  if (table.capacity > 8) {
    disc(brass, 1.21, 0.03, top - 3.43)
    disc('#748f70', 1.23, 0.03, top - 3.55)
    for (let i = 0; i < table.capacity / 2; i++) {
      const a = (i * Math.PI * 4) / table.capacity
      plant(
        k,
        Math.sin(a) * (table.radius - 2.86),
        1.245,
        Math.cos(a) * (table.radius - 2.86),
        0.49,
        i % 2 ? cream : oak,
      )
    }
  }
  plant(k, 0, 1.2, 0, 0.55, cream)
  k.origin.set(0, 0, 0)
  for (let slot = 0; slot < table.capacity; slot++) {
    const { x, z, yaw } = tableSeat(table, slot)
    const look = members[slot]
    const station = new Kit()
    casterChair(station, 0, 0, -1, look ? accent : '#918679')
    if (look) {
      station.add('soft', look.paint, 0, 1.18, 0.99, 1.39, 0.024, 0.69)
      station.add('soft', graphiteDesk, 0, 1.21, 1.01, 1.04, 0.046, 0.55)
      for (let row = 0; row < 3; row++)
        station.add('box', alloyKeys, 0, 1.24, 0.91 + row * 0.09, 0.85, 0.012, 0.055)
      station.add('soft', graphiteDesk, 0, 1.535, 1.3, 1.14, 0.71, 0.085, -0.12)
      station.add('rod', brass, 0.66, 1.255, 1.03, 0.14, 0.18, 0.14)
      mug(station, -0.69, 1.17, 0.885, cream)
    }
    k.place(station, x, z, yaw)
  }
}
function platform(k: Kit, x: number, z: number, width: number, depth: number, finish: string) {
  k.add('box', '#562f28', x, -0.48, z, width, 0.23, depth)
  k.add('box', '#c08b55', x, -0.36, z, width, 0.055, depth)
  k.add('box', '#78462f', x, -0.235, z, width, 0.215, depth)
  k.add('box', finish, x, -0.075, z, width, 0.14, depth)
}

function annex(k: Kit, room: Layout) {
  const { divider, workEnd, hallStart, tiers, across, meetingCount, loungeCount } = room
  const bridge = hallStart - workEnd
  const hall = '#829892'
  platform(k, divider, workEnd + bridge / 2, hallWidth, bridge, hall)
  for (const sign of [-1, 1]) {
    const x = divider + sign * (hallWidth / 2 - 0.06)
    k.add('box', oak, x, 0.42, workEnd + bridge / 2, 0.12, 0.84, bridge)
    k.add('box', light, x, 0.89, workEnd + bridge / 2, 0.2, 0.1, bridge)
    const edge = (sign * room.width) / 2
    k.add('box', oak, (edge + x) / 2, 0.19, workEnd, Math.abs(edge - x), 0.38, 0.14)
    k.add('box', light, (edge + x) / 2, 0.41, workEnd, Math.abs(edge - x), 0.08, 0.21)
  }
  for (let tier = 0; tier < tiers; tier++) {
    const first = tier * across
    const start = zoneStart(room, first)
    const left = divider - hallWidth / 2 - Math.min(across, meetingCount - first) * meetingWidth
    const right =
      divider + hallWidth / 2 + Math.max(0, Math.min(across, loungeCount - first)) * loungeWidth
    platform(k, (left + right) / 2, start - hallWidth / 2, right - left, hallWidth, hall)
    platform(k, divider, start + sharedDepth / 2, hallWidth, sharedDepth, hall)
    for (const side of [-1, 1]) {
      k.add(
        'box',
        cream,
        (left + right) / 2,
        0.01,
        start - hallWidth / 2 + side * 0.77,
        right - left,
        0.02,
        0.055,
      )
      k.add(
        'box',
        cream,
        divider + side * 0.77,
        0.01,
        start + sharedDepth / 2,
        0.055,
        0.02,
        sharedDepth,
      )
    }
  }
  plant(k, divider, 0, room.end - 0.69, 0.9)
  for (const rest of [false, true]) {
    const w = rest ? loungeWidth : meetingWidth
    const accent = rest ? '#48776b' : '#a65f46'
    for (let i = 0; i < (rest ? loungeCount : meetingCount); i++) {
      const z = zoneStart(room, i)
      const x = rest ? loungeDoor(room, i) : meetingOffset(room, i) + meetingX
      const door = rest ? loungeDoor(room, i) : meetingDoor(room, i)
      platform(k, x, z + sharedDepth / 2, w, sharedDepth, rest ? '#e4ba84' : '#bd9676')
      // Cutaway walls preserve the view into each room from the office overview.
      for (const sign of [-1, 1]) {
        const edge = x + (sign * w) / 2
        const jamb = door + sign * 0.94
        const span = Math.abs(jamb - edge)
        k.add('box', accent, (edge + jamb) / 2, 1.35, z, span, 2.7, 0.14)
        k.add('box', light, (edge + jamb) / 2, 2.72, z, span, 0.11, 0.21)
        k.add('box', oak, jamb, 1.39, z, 0.16, 2.78, 0.23)
        if (sign === (rest ? 1 : -1) || i % across === 0) {
          k.add('box', accent, edge, 0.53, z + sharedDepth / 2, 0.14, 1.06, sharedDepth)
          k.add('box', light, edge, 1.1, z + sharedDepth / 2, 0.2, 0.09, sharedDepth)
        }
      }
      k.add('box', oak, door, 2.72, z, 2.04, 0.15, 0.22)
      k.add('box', brass, door, 0.018, z, 1.74, 0.035, 0.24)
      k.add('box', accent, x, 0.22, z + sharedDepth, w, 0.44, 0.14)
      k.add('box', light, x, 0.47, z + sharedDepth, w, 0.08, 0.2)
      if (rest) lounge(k, room, i)
      else conference(k, room, i)
    }
  }
}

export function studio(desks: Look[], room: Layout) {
  const count = room.deskCount
  const k = new Kit()
  platform(k, 0, (room.workEnd + back) / 2, room.width, room.workEnd - back, light)
  annex(k, room)
  desks.slice(0, count).forEach((look, i) => desk(k, i, look, room))
  let start = count
  room.tables.forEach((table, index) => {
    projectIsland(k, table, desks.slice(start, start + table.size), index)
    start += table.size
  })
  for (const side of [-1, 1]) {
    plant(k, side * (room.width / 2 - 0.96), 0, back + 1, 1.06, '#e77d52')
    for (let x = 11; x < room.width / 2 - 2; x += 4) plant(k, side * x, 0, back + 0.8, 0.75, cream)
  }
  if (count > 0 && count <= 7) {
    const { x, z } = seat(7)
    k.origin.set(x, 0, z)
    k.add('soft', oak, 0, 0.52, -0.25, 3.1, 1, 1.15)
    k.add('soft', cream, 0, 1.08, -0.25, 3.22, 0.14, 1.24)
    k.add('soft', '#65767b', 0.04, 1.53, -0.24, 1.38, 0.8, 0.88)
    k.add('box', '#25333a', 0.04, 1.46, 0.22, 1.16, 0.21, 0.04)
    k.add('box', cream, 0.04, 1.4, 0.37, 0.87, 0.035, 0.44)
    k.add('box', cream, 0.04, 2, -0.48, 0.89, 0.59, 0.05, -0.24)
    plant(k, 1.17, 1.15, -0.17, 0.51)
    plant(k, -1.25, 1.15, -0.17, 0.38, '#cf794c')
    k.origin.set(0, 0, 0)
  }
  k.add('soft', oak, -4.57, 0.59, back + 0.47, 3, 1.18, 0.86)
  plant(k, -4.54, 1.18, back + 0.48, 0.62, cream)
  return k
}

function coffeeBar() {
  const k = new Kit()
  k.origin.set(4.57, 0, -back)
  k.add('soft', '#97613c', -4.57, 0.6, back + 0.47, 2.9, 1.2, 0.85)
  for (let i = 0; i < 3; i++) {
    k.add('soft', '#cf925b', -5.51 + i * 0.94, 0.62, back + 0.91, 0.89, 1.05, 0.05)
    k.add('box', dark, -5.51 + i * 0.94, 0.97, back + 0.96, 0.31, 0.05, 0.04)
  }
  k.add('soft', cream, -4.57, 1.26, back + 0.47, 3.06, 0.14, 0.98)
  k.add('soft', '#344444', -4.92, 1.79, back + 0.47, 0.95, 0.94, 0.61)
  k.add('soft', '#c1c2ae', -4.92, 1.99, back + 0.75, 0.95, 0.38, 0.21)
  for (let i = 0; i < 3; i++)
    k.add('ball', i === 0 ? '#fa784b' : dark, -5.15 + i * 0.22, 2, back + 0.86, 0.12, 0.12, 0.06)
  mug(k, -4.92, 1.33, back + 0.8, cream)
  mug(k, -4, 1.33, back + 0.62, '#62a591')
  plant(k, -3.49, 1.33, back + 0.44, 0.41)
  return k
}

export function rear(width: number) {
  const k = new Kit()
  k.add('box', '#eed7ae', 0, 2.09, back - 0.13, width + 0.24, 4.22, 0.26)
  k.add('box', light, 0, 4.23, back - 0.12, width + 0.44, 0.18, 0.44)
  k.add('box', oak, 0, 0.16, back + 0.03, width, 0.31, 0.12)
  for (const x of [-9.64, -6.94, -2.95, 2.95, 6.94, 9.64])
    k.add('box', oak, x, 2.1, back + 0.015, 0.18, 4.21, 0.23)
  for (let x = 10.15; x < width / 2; x += 0.52)
    for (const sign of [-1, 1]) k.add('box', oak, x * sign, 2.1, back + 0.015, 0.08, 4.18, 0.12)
  for (const x of [-8.29, 8.29]) {
    k.add('box', dark, x, 2.36, back + 0.05, 2.16, 2.58, 0.1)
    k.add('box', dark, x, 2.36, back + 0.16, 0.074, 2.47, 0.1)
    k.add('box', dark, x, 2.94, back + 0.16, 2.09, 0.073, 0.1)
    k.add('box', oak, x, 1.05, back + 0.21, 2.3, 0.15, 0.49)
  }
  k.add('box', '#374848', 0, 2.13, back + 0.03, 5.89, 4.1, 0.07)
  for (let i = -14; i <= 14; i++) {
    k.add('box', '#91603d', i * 0.204, 2.13, back + 0.097, 0.117, 4.11, 0.099)
  }
  k.add('box', '#633e2c', 0, 2.78, back + 0.08, 5.5, 2.82, 0.2)
  k.add('box', '#202e33', 0, 2.78, back + 0.18, 5.37, 2.69, 0.12)
  k.add('box', '#557873', -4.93, 1.47, back + 0.017, 3.76, 2.76, 0.056)
  for (let i = 0; i < 4; i++)
    for (let j = 0; j < 7; j++) {
      k.add(
        'box',
        (i + j) % 3 === 0 ? '#638b80' : '#70958b',
        -6.53 + j * 0.53 + (i % 2) * 0.18,
        1.431 + 0.324 * i,
        back + 0.053,
        0.509,
        0.31,
        0.033,
      )
    }
  k.add('box', oak, -4.72, 2.73, back + 0.28, 2.95, 0.12, 0.48)
  for (let i = 0; i < 6; i++) {
    k.add('rod', books[i], -5.82 + i * 0.29, 2.98, back + 0.25, 0.24, 0.38, 0.24)
    k.add('rod', brass, -5.82 + i * 0.29, 3.184, back + 0.25, 0.254, 0.066, 0.254)
    k.add('box', cream, -5.82 + i * 0.29, 2.992, back + 0.366, 0.103, 0.124, 0.012)
  }
  k.add('box', dark, -5.11, 4, back + 0.48, 3.35, 0.087, 0.087)
  for (const x of [-6.36, -3.86]) {
    k.add('box', dark, x, 4, back + 0.25, 0.064, 0.064, 0.52)
    k.add('rod', dark, x, 3.74, back + 0.48, 0.038, 0.563, 0.038)
    k.add('rod', brass, x, 3.504, back + 0.48, 0.142, 0.18, 0.142)
    k.add('pot', '#385354', x, 3.35, back + 0.48, 0.609, 0.27, 0.609, Math.PI)
    k.add('ball', '#fff1bc', x, 3.2, back + 0.48, 0.45, 0.183, 0.45)
  }
  plant(k, -3.68, 2.78, back + 0.23, 0.37)
  k.add('box', oak, 4.78, 1.02, back + 0.3, 3, 1.94, 0.63)
  for (let j = 0; j < 2; j++) {
    k.add('box', '#785039', 4.78, 0.59 + j * 0.94, back + 0.62, 2.79, 0.8, 0.05)
    for (let i = 0; i < 12; i++) {
      const h = 0.44 + ((i * 5 + j * 7) % 4) * 0.079
      k.add(
        'box',
        books[(i * 5 + j) % 6],
        3.54 + i * 0.22,
        0.2 + j * 0.94 + h / 2,
        back + 0.66,
        0.18,
        h,
        0.35,
      )
      k.add('box', cream, 3.54 + i * 0.22, 0.103 + j * 0.94 + h, back + 0.841, 0.137, 0.045, 0.018)
    }
  }
  plant(k, 5.79, 2, back + 0.36, 0.55, '#cc6446')
  for (const x of [3.99, 5.44]) {
    k.add('box', oak, x, 3.13, back + 0.03, 1.18, 1.44, 0.09)
    k.add('box', cream, x, 3.13, back + 0.09, 1.06, 1.31, 0.04)
  }
  return k
}

export function windows(end: number, width: number) {
  const k = new Kit(),
    x = -width / 2,
    depth = end - back,
    center = (end + back) / 2
  k.add('box', '#f4d3a4', x, 0.62, center, 0.26, 1.26, depth)
  k.add('box', light, x + 0.05, 1.31, center, 0.56, 0.16, depth + 0.22)
  k.add('box', oak, x, 4.19, center, 0.36, 0.24, depth + 0.25)
  for (let z = back + 0.2; z < end; z += 0.33)
    k.add('box', oak, x + 0.132, 0.62, z, 0.044, 1.18, 0.044)
  const n = Math.ceil(depth / 1.85)
  for (let i = 0; i <= n; i++)
    k.add('box', dark, x + 0.06, 2.75, back + (depth * i) / n, 0.22, 2.92, 0.096)
  k.add('box', dark, x + 0.05, 3.44, center, 0.2, 0.085, depth)
  for (let i = 0; i < 3; i++) {
    const z = back + ((i + 0.7) * depth) / 3
    plant(k, x + 0.14, 1.39, z - 0.76, 0.38, books[i])
    k.add('box', brass, x + 0.342, 4.21, z, 0.711, 0.068, 0.081)
    for (const s of [-1, 1])
      k.add('rod', brass, x + 0.68, 3.81, z + s * 0.133, 0.024, 0.824, 0.024, s * 0.29)
    k.add('pot', '#b5643b', x + 0.68, 3.24, z, 0.582, 0.438, 0.582)
    for (let j = 0; j < 3; j++) {
      for (let m = 0; m < 5 + j; m++) {
        const phase = j * 4 + m * 0.57
        k.add(
          'leaf',
          books[2],
          x + 0.78 + 0.16 * Math.sin(phase),
          3.435 - 0.137 * m,
          z + 0.26 * (j - 1),
          0.179,
          0.33,
          0.166,
          0.37,
          0,
          0.51 * Math.cos(m),
        )
      }
    }
  }
  return k
}
