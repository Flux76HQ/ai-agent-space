import { Kit } from './kit'

const oak = '#c0804f',
  light = '#f2bf84',
  dark = '#473435',
  cream = '#fff0d6',
  leaf = '#448354'
const books = ['#cf6540', '#faf1da', '#427775', '#eeb343', '#743f45', '#84a9aa']
export const spacing = 3.65
// Fill the central pair and window seats before expanding towards the lounge.
export const seat = (index: number) => {
  const i = [3, 4, 1, 6, 5, 0, 2][index] ?? index
  return { x: ((i % 3) - 1) * 4.45, z: (Math.floor(i / 3) - 1) * spacing }
}
export const front = (count: number) =>
  (Math.max(1, Math.ceil(count / 3) - 1) + (count > 7 ? 1 : 0)) * spacing + 2.16
export const back = -6
export const width = 14.2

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

function sofa(k: Kit, x: number, z: number) {
  k.add('rod', '#d19a61', x, 0.028, z, 4.05, 0.05, 3.3)
  k.add('rod', '#ffe0a5', x, 0.06, z, 3.85, 0.035, 3.1)
  k.add('rod', '#eab77b', x, 0.085, z, 3.67, 0.025, 2.96)
  for (const side of [-1, 1]) {
    k.add('soft', '#804d2d', x + side * 1.25, 0.26, z - 0.48, 0.18, 0.4, 0.8)
    k.add('soft', '#418073', x + side * 1.48, 0.72, z - 0.6, 0.34, 0.83, 1.26)
  }
  k.add('soft', '#35675e', x, 0.51, z - 0.65, 3.08, 0.39, 1.27)
  k.add('soft', '#529484', x, 1.08, z - 1.16, 3.14, 1.25, 0.4, -0.1)
  for (let i = -1; i <= 1; i++) {
    k.add('soft', '#73b09a', x + i * 0.91, 0.77, z - 0.46, 0.89, 0.26, 0.93)
    k.add('soft', '#65a28d', x + i * 0.91, 1.23, z - 0.94, 0.9, 0.96, 0.3, -0.12)
  }
  k.add('soft', '#ffb339', x + 1, 1.16, z - 0.65, 0.58, 0.58, 0.26, -0.18, 0.1, 0.32)
  k.add('soft', '#f9d7a1', x - 1, 1.16, z - 0.65, 0.58, 0.58, 0.26, -0.18, -0.1, -0.3)
  for (const a of [0, 2.1, 4.2])
    k.add('rod', oak, x + 0.45 * Math.cos(a), 0.35, z + 0.89 + 0.26 * Math.sin(a), 0.095, 0.6, 0.095)
  k.add('rod', light, x, 0.66, z + 0.89, 1.63, 0.14, 1)
  mug(k, x + 0.38, 0.73, z + 0.9, cream)
  k.add('box', '#d75c41', x - 0.23, 0.77, z + 0.89, 0.52, 0.08, 0.37, 0, 0.23)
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

export function studio(count: number) {
  const k = new Kit(),
    end = front(count),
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
  const lounge = count <= 7 ? 3.64 : 0
  sofa(k, lounge, end - 1.96)
  plant(k, 6.32, 0, back + 0.96, 1.06, '#e77d52')
  plant(k, -6.28, 0, end - 0.66, 0.96)
  plant(k, 6.34, 0, end - 0.62, 0.71)
  plant(k, -6.26, 0, back + 1, 1.16, '#d97649')
  if (count <= 7) {
    k.add('soft', oak, -0.85, 0.29, end - 0.54, 2.55, 0.56, 0.81)
    k.add('box', dark, -0.85, 0.574, end - 0.54, 2.4, 0.02, 0.69)
    for (let j = 0; j < 5; j++) plant(k, -1.8 + j * 0.47, 0.34, end - 0.54, 0.44 + 0.1 * (j % 3), oak)
    const z = end - 2.59
    k.add('rod', '#bb7557', -0.42, 0.035, z, 3.03, 0.064, 2.85)
    k.add('rod', '#e9a478', -0.42, 0.073, z, 2.87, 0.027, 2.69)
    k.add('rod', '#77503e', -0.42, 0.49, z, 0.18, 0.8, 0.18)
    k.add('rod', '#724c38', -0.42, 0.13, z, 0.74, 0.09, 0.74)
    k.add('rod', cream, -0.42, 0.91, z, 1.64, 0.12, 1.64)
    for (const sign of [-1, 1]) {
      const x = -0.42 + sign * 0.99
      for (const a of [0, 2.1, 4.2])
        k.add(
          'rod',
          oak,
          x + 0.22 * Math.cos(a),
          0.31,
          z + sign * 0.51 + 0.22 * Math.sin(a),
          0.09,
          0.49,
          0.09,
        )
      k.add('rod', '#35786e', x, 0.6, z + sign * 0.51, 0.72, 0.19, 0.72)
      k.add('box', '#fffbef', -0.44 + 0.19 * sign, 1.01, z + 0.19, 0.36, 0.058, 0.51, 0, 0, sign * 0.08)
    }
    plant(k, -0.18, 0.97, z - 0.34, 0.27, '#e07549')
    mug(k, -0.87, 0.97, z - 0.18, '#4b8785')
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
  for (const x of [-6.94, -2.95, 2.95, 6.94]) k.add('box', oak, x, 2.1, back + 0.015, 0.18, 4.21, 0.23)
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
