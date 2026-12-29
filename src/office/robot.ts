import { alloy, graphite, type Look } from '../people'
import { Kit } from './kit'

const rubber = '#182332'
const brass = '#dd9f53'

export function helmet({ shell, paint, light, crown, side }: Look) {
  const k = new Kit()
  k.add('helmet', paint, 0, 0, 0, 1, 1, 1, Math.PI / 2)
  k.add('gasket', graphite, 0, 0, 0, 1, 1, 1, Math.PI / 2)
  k.add('bezel', shell, 0, 0, 0, 1, 1, 1, Math.PI / 2)
  // Concentric ear mechanisms.
  for (const sign of [-1, 1]) {
    for (const [x, r, length, color] of [
      [0.608, 0.512, 0.126, rubber],
      [0.664, 0.448, 0.147, paint],
      [0.746, 0.321, 0.046, shell],
      [0.775, 0.202, 0.026, graphite],
      [0.791, 0.123, 0.019, light],
    ] as const)
      k.add('rod', color, sign * x, -0.015, -0.025, r, length, r, 0, 0, Math.PI / 2)
    for (let i = 0; i < 3; i++) {
      k.add(
        'pod',
        rubber,
        sign * 0.233,
        (i - 1) * 0.094,
        -0.535,
        0.155,
        0.042,
        0.044,
        0,
        -sign * 0.19,
      )
    }
    k.add('ball', brass, sign * 0.506, 0.235, 0.279, 0.075, 0.075, 0.067)
  }
  k.add('pod', shell, 0, -0.04, -0.505, 0.278, 0.268, 0.107)
  k.add('rod', paint, 0, -0.04, -0.569, 0.157, 0.026, 0.157, Math.PI / 2)

  if (crown === 'audio') {
    k.add('ring', graphite, 0, 0.035, -0.067, 1.51, 1.27, 1.44)
    k.add('pod', paint, 0, 0.59, -0.06, 0.586, 0.12, 0.31)
    k.add('rod', graphite, 0.627, -0.195, 0.276, 0.052, 0.68, 0.052, 1.1, 0, 0.29)
    k.add('pod', paint, 0.543, -0.343, 0.544, 0.219, 0.125, 0.143)
  } else if (crown === 'peak') {
    k.add('ball', paint, 0, 0.34, 0.026, 1.243, 0.473, 1.103)
    k.add('pod', paint, 0, 0.339, 0.488, 1.19, 0.095, 0.555, 0.075)
    k.add('ball', brass, 0, 0.569, 0.017, 0.146, 0.078, 0.146)
  } else if (crown === 'crest') {
    for (let i = -1; i <= 1; i++)
      k.add(
        'pod',
        i === 0 ? paint : graphite,
        i * 0.14,
        0.492,
        -0.04,
        0.118,
        i === 0 ? 0.24 : 0.143,
        0.57,
      )
  } else if (crown === 'leaf') {
    k.add('rod', graphite, 0, 0.528, 0, 0.215, 0.133, 0.215)
    for (const s of [-1, 1])
      k.add(
        'ball',
        s === 1 ? paint : '#7fb76b',
        s * 0.131,
        0.677,
        0,
        0.199,
        0.421,
        0.128,
        0,
        0,
        -s * 0.9,
      )
  } else if (crown === 'fin') {
    for (const s of [-1, 1]) {
      k.add('pod', paint, s * 0.475, 0.405, -0.051, 0.225, 0.53, 0.326, -0.23, 0, -s * 0.37)
      k.add('pod', light, s * 0.506, 0.489, 0.085, 0.105, 0.218, 0.071, -0.23, 0, -s * 0.37)
    }
  } else {
    for (const s of crown === 'twin' ? [-1, 1] : [side]) {
      k.add('rod', graphite, s * 0.32, 0.463, -0.033, 0.166, 0.118, 0.166, 0, 0, -s * 0.35)
      k.add('rod', brass, s * 0.369, 0.592, -0.033, 0.05, 0.295, 0.05, 0, 0, -s * 0.35)
      k.add('ball', paint, s * 0.424, 0.745, -0.033, 0.228, 0.228, 0.228)
      k.add('ball', light, s * 0.431, 0.774, 0.052, 0.121, 0.121, 0.083)
    }
  }
  return k
}

export function chassis({ paint, light, shell, badge }: Look) {
  const k = new Kit()
  k.add('pod', graphite, 0, 0.795, 0, 0.633, 0.296, 0.486)
  k.add('rod', alloy, 0, 0.927, 0, 0.44, 0.18, 0.44)
  k.add('torso', paint, 0, 1.23, 0, 1, 1, 1)
  k.add('pod', shell, 0, 1.26, 0.26, 0.61, 0.488, 0.26)
  k.add('rod', graphite, 0, 1.593, 0, 0.416, 0.257, 0.416)
  k.add('rod', brass, 0, 1.57, 0, 0.494, 0.08, 0.494)
  k.add('pod', graphite, 0, 1.23, -0.332, 0.53, 0.564, 0.21)
  for (let i = 0; i < 3; i++)
    k.add('pod', i < 2 ? paint : alloy, 0, 1.11 + i * 0.108, -0.446, 0.31, 0.059, 0.048)
  k.add('rod', graphite, 0, 1.268, 0.399, 0.351, 0.099, 0.351, Math.PI / 2)
  k.add('rod', paint, 0, 1.268, 0.454, 0.274, 0.024, 0.274, Math.PI / 2)
  if (badge === 0) k.add('ring', light, 0, 1.268, 0.478, 0.19, 0.19, 0.218)
  else if (badge === 1) k.add('pod', light, 0, 1.268, 0.478, 0.136, 0.136, 0.024, 0, 0, Math.PI / 4)
  else for (const s of [-1, 1]) k.add('pod', light, s * 0.047, 1.268, 0.478, 0.052, 0.143, 0.033)
  return k
}

export function forearm({ paint, shell }: Look, side: number) {
  const k = new Kit()
  k.add('ball', graphite, 0, 0, 0, 0.247, 0.247, 0.247)
  k.add('rod', alloy, side * 0.116, 0, 0, 0.145, 0.045, 0.145, 0, 0, Math.PI / 2)
  k.add('pod', shell, 0, -0.181, 0, 0.262, 0.304, 0.282)
  k.add('rod', paint, 0, -0.276, 0, 0.266, 0.071, 0.266)
  k.add('ball', graphite, 0, -0.345, 0, 0.198, 0.198, 0.198)
  k.add('pod', shell, 0, -0.46, 0, 0.305, 0.223, 0.168)
  for (let i = -1; i <= 1; i++) {
    k.add(
      'pod',
      shell,
      i * 0.115,
      -0.635 + 0.022 * Math.abs(i),
      0.023,
      0.087,
      0.207,
      0.124,
      -0.23,
      0,
      i * 0.16,
    )
  }
  k.add('pod', paint, -side * 0.149, -0.47, 0.045, 0.107, 0.182, 0.125, -0.1, 0, -side * 0.51)
  return k
}

export function upperArm({ paint, shell }: Look, side: number) {
  const k = new Kit()
  k.add('ball', graphite, 0, 0, 0, 0.342, 0.342, 0.342)
  k.add('pod', paint, side * 0.044, -0.05, 0, 0.348, 0.335, 0.363)
  k.add('rod', shell, side * 0.211, -0.038, 0, 0.169, 0.046, 0.169, 0, 0, Math.PI / 2)
  k.add('rod', alloy, 0, -0.272, 0, 0.177, 0.238, 0.177)
  return k
}

export function shin({ paint, shell }: Look) {
  const k = new Kit()
  k.add('ball', graphite, 0, 0, 0, 0.25, 0.25, 0.249)
  k.add('pod', shell, 0, -0.153, 0, 0.308, 0.27, 0.309)
  k.add('rod', paint, 0, -0.233, 0, 0.299, 0.076, 0.299)
  k.add('boot', graphite, 0, -0.377, 0.017, 1.03, 0.62, 1.03)
  k.add('boot', paint, 0, -0.311, 0.018, 1, 0.86, 1)
  k.add('pod', shell, 0, -0.309, 0.291, 0.29, 0.111, 0.104)
  return k
}

export const thigh = new Kit()
thigh.add('rod', graphite, 0, -0.154, 0, 0.213, 0.35, 0.213)
thigh.add('pod', alloy, 0, -0.124, 0, 0.292, 0.292, 0.314)
