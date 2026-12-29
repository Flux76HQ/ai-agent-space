import { Kit } from './kit'
import {
  back,
  loungePlace,
  meetingPlace,
  meetingX,
  seat,
  sofas,
  width,
  zoneStart,
  type Layout,
} from './layout'

const oak = '#c0804f',
  light = '#f2bf84',
  dark = '#473435',
  cream = '#fff0d6',
  leaf = '#448354'
const books = ['#cf6540', '#faf1da', '#427775', '#eeb343', '#743f45', '#84a9aa']

function plant(k: Kit, x: number, y: number, z: number, s: number, color = cream) {
  k.add('pot', color, x, y + 0.36 * s, z, 0.93 * s, 0.76 * s, 0.93 * s)
  k.add('rod', color, x, y + 0.71 * s, z, 0.99 * s, 0.16 * s, 0.99 * s)
  k.add('rod', '#674635', x, y + 0.8 * s, z, 0.84 * s, 0.03 * s, 0.84 * s)
  for (let i = 0; i < 11; i++) {
    const a = i * 2.4,
      r = (i % 3) * 0.125 + 0.08
    k.add(
      'ball',
      [leaf, '#81ae53', '#317656', '#5f9956'][i % 4],
      x + s * r * Math.sin(a),
      y + s * (1.45 - r),
      z + s * r * Math.cos(a),
      0.32 * s,
      (1.03 - r) * s,
      0.19 * s,
      0,
      a,
      0,
    )
    k.add(
      'ball',
      i % 2 ? '#519850' : '#81b465',
      x + 1.6 * s * r * Math.sin(a),
      y + s * (1.8 - r * 1.5),
      z + 1.6 * s * r * Math.cos(a),
      0.36 * s,
      0.9 * s,
      0.14 * s,
      r * 3,
      a,
      0,
    )
  }
}
function mug(k: Kit, x: number, y: number, z: number, c: string) {
  k.add('rod', c, x, y + 0.14, z, 0.22, 0.28, 0.22)
  k.add('rod', dark, x, y + 0.282, z, 0.18, 0.012, 0.18)
  k.add('ring', c, x + 0.11, y + 0.15, z, 0.17, 0.18, 0.23)
}

function lounge(k: Kit, room: Layout, row: number) {
  const start = zoneStart(room, row)
  sofas.forEach((x, i) => {
    const slot = row * 12 + i * 3
    const z = loungePlace(room, slot).path.at(-1)!.z
    const frame = i ? '#a9533e' : '#35675e'
    const cloth = i ? '#ee9864' : '#73b09a'
    k.add('soft', i ? '#91b1b3' : '#edbc77', x, 0.036, start + 3.32, 4.74, 0.07, 5.33)
    k.add('soft', cream, x, 0.078, start + 3.32, 4.5, 0.022, 5.09)
    k.add('soft', i ? '#abcccb' : '#ffdaa0', x, 0.094, start + 3.32, 4.39, 0.018, 4.98)
    for (const side of [-1, 1]) {
      k.add('soft', dark, x + side * 1.64, 0.29, z, 0.18, 0.38, 0.9)
      k.add('soft', frame, x + side * 2, 0.76, z, 0.28, 0.98, 1.47)
    }
    k.add('soft', frame, x, 0.51, z, 4.05, 0.39, 1.42)
    k.add('soft', frame, x, 1.12, z - 0.63, 4.18, 1.38, 0.39, -0.1)
    for (let n = 0; n < 3; n++) {
      const cushion = loungePlace(room, slot + n).path.at(-1)!
      const stool = loungePlace(room, slot + n + 6).path.at(-1)!
      k.add('soft', cloth, cushion.x, 0.74, z, 1.22, 0.29, 1.21)
      k.add('soft', cloth, cushion.x, 1.27, z - 0.53, 1.22, 1, 0.33, -0.1)
      k.add('rod', frame, stool.x, 0.4, stool.z, 1, 0.61, 1)
      k.add('rod', n === 0 ? '#f3b04e' : cloth, stool.x, 0.75, stool.z, 1.04, 0.2, 1.04)
    }
    const table = z + 2.02
    k.add('rod', oak, x, 0.36, table, 1.33, 0.58, 0.72)
    k.add('rod', light, x, 0.68, table, 2.4, 0.16, 1.22)
    plant(k, x, 0.76, table, 0.33, cream)
    mug(k, x + 0.67, 0.76, table, cream)
    k.add('box', books[i * 2], x - 0.6, 0.815, table, 0.58, 0.1, 0.41, 0, 0.16)
    k.add('box', cream, x - 0.6, 0.88, table, 0.53, 0.035, 0.37, 0, 0.16)
  })
  plant(k, 9.13, 0, start + 1.65, 0.84)
  plant(k, -1.9, 0, start + 4.35, 0.7, '#d76e4e')
  k.add('rod', dark, 9.18, 0.12, start + 4.4, 0.68, 0.16, 0.68)
  k.add('rod', oak, 9.18, 1.42, start + 4.4, 0.09, 2.71, 0.09)
  k.add('pot', '#ffd789', 9.18, 2.72, start + 4.4, 0.93, 0.65, 0.93, Math.PI)
}

function conference(k: Kit, room: Layout, row: number) {
  const x = meetingX,
    z = zoneStart(room, row) + 3.18
  k.add('soft', '#b87654', x, 0.034, z, 5.98, 0.06, 5.42)
  k.add('soft', '#e8ab7d', x, 0.075, z, 5.76, 0.04, 5.19)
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
    const side = i % 2 ? 1 : -1
    k.add('rod', dark, pos.x, 0.4, pos.z, 0.13, 0.65, 0.13)
    k.add('rod', dark, pos.x, 0.16, pos.z, 0.76, 0.11, 0.76)
    k.add('soft', '#396062', pos.x, 0.75, pos.z, 1.02, 0.2, 0.95)
    k.add('soft', '#427e7a', pos.x, 1.14, pos.z + side * 0.45, 1.02, 0.87, 0.2, side * 0.12)
    if (i % 3 === 0) {
      k.add('box', '#617279', pos.x, 1.24, z + side * 0.53, 0.94, 0.06, 0.54)
      k.add('soft', '#445668', pos.x, 1.54, z + side * 0.29, 0.94, 0.64, 0.06, side * 0.19)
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
}

function desk(k: Kit, i: number) {
  const { x, z } = seat(i)
  k.origin.set(x, 0, z)
  const tone = ['#a6c6b3', '#f1c075', '#98b5cc', '#cd967b', '#acadc4', '#9dbdb8'][i % 6]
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
  k.add('soft', '#f3ca91', 0, 1.086, 0.4, 2.99, 0.092, 1.19)
  k.add('soft', '#44635f', -0.02, 1.144, 0.38, 1.62, 0.032, 0.72)
  k.add('soft', dark, -0.56, 1.18, 0.68, 0.51, 0.06, 0.32)
  k.add('rod', dark, -0.56, 1.39, 0.68, 0.085, 0.4, 0.085)
  k.add('soft', '#2f323d', -0.56, 1.68, 0.65, 1.23, 0.8, 0.12, -0.12)
  k.add('box', '#ffeddb', 0.22, 1.17, 0.23, 0.74, 0.054, 0.24)
  for (let r = 0; r < 3; r++) k.add('box', '#a8a5a2', 0.22, 1.2, 0.16 + r * 0.066, 0.64, 0.006, 0.025)
  mug(k, 1.11, 1.13, 0.22, i % 2 ? '#f08c47' : cream)
  plant(k, -1.24, 1.13, 0.66, 0.31, i % 2 ? '#f2a336' : '#e17455')
  k.add('soft', books[i % 6], 0.99, 1.18, 0.78, 0.53, 0.08, 0.33, 0, -0.17)
  k.add('soft', cream, 0.99, 1.234, 0.78, 0.49, 0.03, 0.32, 0, -0.17)
  k.add('rod', dark, 0.24, 0.36, -0.65, 0.14, 0.56, 0.14)
  k.add('rod', '#404553', 0.24, 0.17, -0.65, 0.82, 0.13, 0.82)
  k.add('soft', '#424858', 0.24, 0.69, -0.65, 0.95, 0.22, 0.95)
  k.add('soft', '#404854', 0.24, 1.19, -1, 0.94, 1.12, 0.28, -0.1)
  k.add('rod', dark, 1.28, 1.19, 0.73, 0.25, 0.09, 0.25)
  k.add('rod', dark, 1.28, 1.58, 0.73, 0.05, 0.77, 0.05)
  k.add('pot', dark, 1.28, 1.99, 0.73, 0.32, 0.19, 0.32)
  k.origin.set(0, 0, 0)
}

export function studio(count: number, room: Layout) {
  const k = new Kit(),
    end = room.end,
    depth = end - back,
    center = (end + back) / 2
  k.add('box', '#a97351', 0, -0.36, center, width + 0.2, 0.46, depth + 0.2)
  k.add('box', '#ffe1aa', 0, -0.15, center, width + 0.24, 0.22, depth + 0.24)
  const woods = ['#edbe86', '#f6cb97', '#f1c58d', '#ffd8a2', '#efc48c', '#f6ce9e']
  const rows = Math.ceil(depth / 0.42)
  for (let r = 0; r < rows; r++) {
    let x = -width / 2
    for (let j = 0; x < width / 2; j++) {
      const length = Math.min(j === 0 ? 1.6 + ((r * 1.7) % 3) : 3.65, width / 2 - x)
      k.add(
        'box',
        woods[(r * 5 + j * 3) % 6],
        x + length / 2,
        -0.027,
        back + ((r + 0.5) * depth) / rows,
        length - 0.012,
        0.055,
        depth / rows - 0.009,
      )
      x += length
    }
  }
  for (let i = 0; i < count; i++) desk(k, i)
  for (let row = 0; row < room.rows; row++) {
    conference(k, room, row)
    lounge(k, room, row)
  }
  plant(k, 8.89, 0, back + 0.96, 1.06, '#e77d52')
  plant(k, -8.78, 0, back + 1, 1.16, '#d97649')
  if (count <= 7) {
    k.add('soft', oak, 7.18, 0.52, -3.9, 3.1, 1, 1.15)
    k.add('soft', cream, 7.18, 1.08, -3.9, 3.22, 0.14, 1.24)
    k.add('soft', '#65767b', 7.22, 1.53, -3.89, 1.38, 0.8, 0.88)
    k.add('box', '#25333a', 7.22, 1.46, -3.43, 1.16, 0.21, 0.04)
    k.add('box', cream, 7.22, 1.4, -3.28, 0.87, 0.035, 0.44)
    k.add('box', cream, 7.22, 2, -4.13, 0.89, 0.59, 0.05, -0.24)
    plant(k, 8.35, 1.15, -3.82, 0.51)
    plant(k, 5.93, 1.15, -3.82, 0.38, '#cf794c')
  }
  // Coffee bar with a grinder, espresso machine and stacked cups.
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

export function rear() {
  const k = new Kit()
  k.add('box', '#ffe4bc', 0, 2.09, back - 0.13, width + 0.24, 4.22, 0.26)
  k.add('box', light, 0, 4.23, back - 0.12, width + 0.44, 0.18, 0.44)
  k.add('box', oak, 0, 0.16, back + 0.03, width, 0.31, 0.12)
  for (const x of [-9.64, -6.94, -2.95, 2.95, 6.94, 9.64])
    k.add('box', oak, x, 2.1, back + 0.015, 0.18, 4.21, 0.23)
  for (const x of [-8.29, 8.29]) {
    k.add('box', '#72989b', x, 2.36, back + 0.05, 2.16, 2.58, 0.1)
    for (const sign of [-1, 1])
      k.add('box', '#b2dce0', x + sign * 0.51, 2.36, back + 0.11, 0.93, 2.37, 0.04)
    k.add('box', oak, x, 1.05, back + 0.21, 2.3, 0.15, 0.49)
  }
  k.add('box', '#633e2c', 0, 2.78, back + 0.08, 5.5, 2.82, 0.2)
  k.add('box', '#202e33', 0, 2.78, back + 0.18, 5.37, 2.69, 0.12)
  k.add('box', oak, -4.72, 2.73, back + 0.28, 2.95, 0.12, 0.48)
  for (let i = 0; i < 6; i++)
    k.add('rod', books[i], -5.82 + i * 0.29, 2.98, back + 0.25, 0.24, 0.38, 0.24)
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
    }
  }
  plant(k, 5.79, 2, back + 0.36, 0.55, '#cc6446')
  for (const x of [3.99, 5.44]) {
    k.add('box', oak, x, 3.13, back + 0.03, 1.18, 1.44, 0.09)
    k.add('box', cream, x, 3.13, back + 0.09, 1.06, 1.31, 0.04)
    k.add('ball', x < 5 ? '#f49741' : '#d26649', x, 3.26, back + 0.13, 0.72, 0.72, 0.04)
    k.add('box', x < 5 ? '#508581' : '#e5ad65', x, 2.91, back + 0.15, 0.87, 0.24, 0.03)
    k.add('box', '#6e5241', x, 2.7, back + 0.15, 0.58, 0.052, 0.03)
  }
  return k
}

export function windows(end: number, night: boolean) {
  const k = new Kit(),
    x = -width / 2,
    depth = end - back,
    center = (end + back) / 2
  k.add('box', '#f4d3a4', x, 0.62, center, 0.26, 1.26, depth)
  k.add('box', light, x + 0.05, 1.31, center, 0.56, 0.16, depth + 0.22)
  k.add('box', oak, x, 4.19, center, 0.36, 0.24, depth + 0.25)
  k.add('box', night ? '#304063' : '#abd5e4', x - 0.1, 2.73, center, 0.07, 2.83, depth)
  for (let i = 0; i < depth * 1.7; i++) {
    const h = 0.43 + ((i * 7) % 5) * 0.19
    k.add(
      'box',
      night ? '#4f5774' : '#85b4c8',
      x - 0.04,
      1.39 + h / 2,
      back + 0.32 + i * 0.575,
      0.07,
      h,
      0.56,
    )
    for (let j = 0; j < 3; j++)
      k.add(
        'box',
        night ? '#ffda80' : '#d4e9ec',
        x,
        1.24 + h,
        back + 0.16 + i * 0.575 + j * 0.15,
        0.02,
        0.14,
        0.07,
      )
  }
  const n = Math.ceil(depth / 1.85)
  for (let i = 0; i <= n; i++)
    k.add('box', '#795237', x + 0.06, 2.75, back + (depth * i) / n, 0.22, 2.92, 0.116)
  k.add('box', '#795237', x + 0.05, 3.44, center, 0.2, 0.09, depth)
  for (let i = 0; i < 3; i++) plant(k, x + 0.14, 1.39, back + 2 + i * 3, 0.38, books[i])
  return k
}
