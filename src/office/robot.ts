import { alloy, graphite, type Look } from '../people'
import { Kit } from './kit'

const rubber = '#182332'
const brass = '#dd9f53'

export function helmet({ shell, paint, light, crown, side, accent, glasses, outfit }: Look) {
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

  if (glasses !== 'none') {
    const frame = outfit === 'writer' ? '#4b3038' : brass
    for (const sign of [-1, 1]) {
      if (glasses === 'round')
        k.add('ring', frame, sign * 0.235, -0.035, 0.641, 0.407, 0.411, 0.34, 0, sign * 0.256)
      else
        for (const edge of [-1, 1]) {
          k.add(
            'soft',
            frame,
            sign * 0.235,
            -0.035 + 0.135 * edge,
            0.64,
            0.363,
            0.029,
            0.033,
            0,
            sign * 0.256,
          )
          k.add(
            'soft',
            frame,
            sign * (0.235 + edge * 0.168),
            -0.035,
            0.64 - edge * 0.043,
            0.029,
            0.299,
            0.038,
          )
        }
      k.add(
        'rod',
        frame,
        sign * 0.512,
        0.016,
        0.373,
        0.026,
        0.499,
        0.026,
        Math.PI / 2,
        -sign * 0.437,
      )
      k.add('ball', brass, sign * 0.421, 0.016, 0.599, 0.059, 0.059, 0.059)
    }
    k.add('pod', frame, 0, -0.01, 0.685, 0.147, 0.031, 0.043)
  }
  if (crown === 'audio') {
    k.add('ring', graphite, 0, 0.035, -0.067, 1.51, 1.27, 1.44)
    k.add('pod', paint, 0, 0.59, -0.06, 0.586, 0.12, 0.31)
    k.add('rod', graphite, 0.627, -0.195, 0.276, 0.052, 0.68, 0.052, 1.1, 0, 0.29)
    k.add('pod', paint, 0.543, -0.343, 0.544, 0.219, 0.125, 0.143)
    if (outfit === 'coder') {
      k.add('ring', rubber, 0, 0.023, -0.052, 1.67, 1.48, 1.4)
      k.add('pod', paint, 0, 0.67, -0.03, 0.61, 0.148, 0.261)
      for (const s of [-1, 1]) {
        for (const [x, r, d, c] of [
          [0.69, 0.666, 0.19, rubber],
          [0.78, 0.573, 0.17, paint],
          [0.858, 0.436, 0.052, accent],
          [0.886, 0.338, 0.045, graphite],
        ] as const)
          k.add('rod', c, s * x, 0.018, -0.04, r, d, r, 0, 0, Math.PI / 2)
      }
    }
  } else if (crown === 'beret') {
    k.add('ball', paint, 0, 0.51, -0.018, 1.38, 0.457, 1.111, 0.018, 0, -0.115)
    k.add('rod', '#592532', 0, 0.433, 0.006, 1.176, 0.116, 0.92, 0.018, 0, -0.12)
    k.add('pod', paint, -0.111, 0.746, -0.077, 0.115, 0.099, 0.135)
    k.add('rod', '#ffc343', 0.655, 0.256, 0.163, 0.077, 0.652, 0.077, -0.53, 0, -0.19)
    k.add('rod', alloy, 0.708, 0.49, 0.024, 0.084, 0.078, 0.084, -0.53, 0, -0.19)
    k.add('rod', '#ef7b79', 0.72, 0.55, -0.011, 0.078, 0.073, 0.078, -0.53, 0, -0.19)
  } else if (crown === 'radio') {
    k.add('soft', rubber, 0, 0.345, 0.36, 1.161, 0.103, 0.35, -0.04)
    k.add('soft', accent, 0, 0.338, 0.541, 0.814, 0.034, 0.025)
    for (const s of [-1, 1]) {
      k.add('soft', paint, s * 0.553, 0.227, 0.324, 0.115, 0.271, 0.34, 0, 0, s * 0.21)
      k.add('soft', accent, s * 0.595, 0.203, 0.474, 0.049, 0.129, 0.043, 0, 0, s * 0.21)
    }
    k.add('pod', rubber, 0.695, -0.091, 0.081, 0.171, 0.448, 0.255)
    k.add('rod', rubber, 0.742, 0.285, -0.028, 0.056, 0.526, 0.056, -0.25, 0, -0.12)
    k.add('rod', accent, 0.77, 0.55, -0.098, 0.064, 0.065, 0.064, -0.25, 0, -0.12)
    k.add('rod', rubber, 0.56, -0.225, 0.393, 0.046, 0.512, 0.046, 1.82, -0.6)
    k.add('pod', accent, 0.444, -0.294, 0.565, 0.141, 0.077, 0.112)
    for (let i = -1; i <= 1; i++) k.add('pod', graphite, i * 0.14, 0.492, -0.04, 0.118, 0.137, 0.57)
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
  } else if (crown === 'twin' || crown === 'aerial') {
    for (const s of crown === 'twin' ? [-1, 1] : [side]) {
      k.add('rod', graphite, s * 0.32, 0.463, -0.033, 0.166, 0.118, 0.166, 0, 0, -s * 0.35)
      k.add('rod', brass, s * 0.369, 0.592, -0.033, 0.05, 0.295, 0.05, 0, 0, -s * 0.35)
      k.add('ball', paint, s * 0.424, 0.745, -0.033, 0.228, 0.228, 0.228)
      k.add('ball', light, s * 0.431, 0.774, 0.052, 0.121, 0.121, 0.083)
    }
  }
  return k
}

export function chassis({ paint, accent, shell, outfit, emblem, grade }: Look) {
  const k = new Kit()
  k.add('pod', graphite, 0, 0.795, 0, 0.633, 0.296, 0.486)
  k.add('rod', alloy, 0, 0.927, 0, 0.44, 0.18, 0.44)
  k.add('torso', paint, 0, 1.2, 0.006, 1.116, 1.12, 1.157)
  k.add('pod', paint, 0, 0.906, 0, 0.82, 0.175, 0.634)
  k.add('pod', outfit === 'security' ? rubber : paint, 0, 0.866, 0, 0.83, 0.109, 0.64)
  k.add('rod', graphite, 0, 1.593, 0, 0.416, 0.257, 0.416)
  k.add('rod', brass, 0, 1.57, 0, 0.494, 0.08, 0.494)
  k.add('pod', graphite, 0, 1.23, -0.332, 0.53, 0.564, 0.21)
  for (let i = 0; i < 3; i++)
    k.add('pod', i < 2 ? paint : alloy, 0, 1.11 + i * 0.108, -0.446, 0.31, 0.059, 0.048)
  const white = '#fff8e8'
  const formal = outfit === 'lead' || outfit === 'manager'
  const lapel = outfit === 'lead' ? '#395a84' : outfit === 'manager' ? '#84411f' : '#b05463'
  if (formal || outfit === 'review' || outfit === 'writer') {
    const shirt = outfit === 'writer' ? '#532737' : white
    k.add('rod', shirt, 0, 1.543, 0, 0.686, 0.167, 0.637)
    k.add('triangle', shirt, 0, 1.373, 0.402, 0.459, 0.397, 0.026)
    if (formal) {
      k.add('soft', outfit === 'lead' ? accent : graphite, 0, 1.422, 0.441, 0.096, 0.201, 0.045)
      k.add('shield', outfit === 'lead' ? accent : graphite, 0, 1.316, 0.45, 0.131, 0.174, 0.03)
    }
    for (const s of [-1, 1]) {
      if (outfit === 'review') {
        k.add('pod', accent, s * 0.121, 1.377, 0.43, 0.064, 0.441, 0.041, 0, 0, -s * 0.588)
        k.add('triangle', brass, s * 0.092, 1.46, 0.46, 0.142, 0.135, 0.042, 0, 0, -s * 1.57)
        k.add('pod', brass, 0, 1.46, 0.493, 0.085, 0.08, 0.045)
        for (let n = 0; n < 3; n++)
          k.add(
            'box',
            n === 1 ? accent : '#245842',
            s * (0.106 + n * 0.088),
            1.142,
            0.42 - n * 0.029,
            0.059,
            0.059,
            0.018,
            0,
            s * 0.36,
            0.785,
          )
      } else {
        k.add('triangle', lapel, s * 0.132, 1.335, 0.418, 0.186, 0.45, 0.027, 0, 0, -s * 0.48)
        k.add('triangle', lapel, s * 0.213, 1.486, 0.411, 0.145, 0.152, 0.032, 0, 0, -s * 0.67)
        if (formal)
          k.add('triangle', white, s * 0.101, 1.488, 0.453, 0.15, 0.157, 0.025, 0, 0, -s * 0.31)
      }
      k.add('soft', graphite, s * 0.259, 1.027, 0.308, 0.194, 0.042, 0.083, 0, s * 0.43, s * 0.074)
    }
    if (outfit === 'lead') {
      k.add('triangle', white, -0.255, 1.328, 0.397, 0.15, 0.069, 0.022, 0, 0, Math.PI)
      k.add('soft', lapel, -0.25, 1.29, 0.394, 0.188, 0.04, 0.055)
    }
    for (const y of [1.109, 0.99, 0.88])
      k.add(
        'rod',
        outfit === 'review' ? white : brass,
        0,
        y,
        y > 1.05 ? 0.415 : 0.353,
        0.055,
        0.027,
        0.055,
        Math.PI / 2,
      )
  } else if (outfit === 'coder') {
    k.add('pod', '#193e67', 0, 1.49, -0.237, 1.047, 0.47, 0.711, 0.18)
    k.add('ring', paint, 0, 1.523, -0.076, 1.155, 1.06, 1.47, Math.PI / 2)
    k.add('pod', graphite, 0, 0.888, 0, 0.876, 0.118, 0.659)
    k.add('soft', accent, 0, 1.061, 0.382, 0.03, 0.266, 0.034)
    for (const s of [-1, 1]) {
      k.add('rod', white, s * 0.211, 1.331, 0.433, 0.029, 0.425, 0.029, -0.147, 0, s * 0.235)
      k.add('rod', brass, s * 0.26, 1.112, 0.468, 0.045, 0.068, 0.045)
      k.add('soft', paint, s * 0.197, 1.025, 0.34, 0.243, 0.126, 0.072, 0, s * 0.315, -s * 0.11)
    }
  } else if (outfit === 'security') {
    k.add('pod', rubber, 0, 1.52, -0.026, 0.813, 0.232, 0.76)
    k.add('pod', accent, 0, 1.544, -0.019, 0.82, 0.046, 0.771)
    k.add('pod', rubber, 0, 1.001, 0, 0.881, 0.128, 0.71)
    k.add('pod', alloy, 0, 1, 0.368, 0.221, 0.121, 0.035)
    k.add('box', accent, 0, 1.304, 0.431, 0.035, 0.412, 0.047)
    k.add('soft', rubber, -0.228, 1.231, 0.379, 0.225, 0.17, 0.069, 0, -0.25)
    for (const s of [-1, 1]) {
      k.add('box', alloy, -0.228, 1.26 + s * 0.028, 0.417, 0.149, 0.016, 0.019, 0, -0.25)
      k.add('soft', rubber, s * 0.302, 0.981, 0.305, 0.144, 0.214, 0.138, 0, s * 0.42)
    }
  } else {
    k.add('pod', shell, 0, 1.26, 0.26, 0.61, 0.488, 0.31)
    if (outfit === 'visitor')
      for (const s of [-1, 1])
        k.add('soft', accent, s * 0.086, 1.38, 0.44, 0.036, 0.402, 0.025, 0, 0, -s * 0.435)
  }
  k.origin.set(
    outfit === 'coder' || outfit === 'visitor' || outfit === 'standard' ? 0 : 0.265,
    1.303,
    0.417,
  )
  if (emblem === 'code') {
    k.add('soft', '#143674', 0, 0, 0.022, 0.413, 0.214, 0.053)
    for (const s of [-1, 1])
      for (const edge of [-1, 1])
        k.add(
          'soft',
          white,
          s * 0.122,
          edge * 0.031,
          0.064,
          0.031,
          0.097,
          0.017,
          0,
          0,
          s * edge * 0.83,
        )
    k.add('soft', accent, 0, 0, 0.061, 0.025, 0.149, 0.015, 0, 0, -0.3)
  } else if (emblem === 'shield') {
    k.add('shield', accent, 0, 0, 0.007, 0.226, 0.243, 0.026)
    k.add('shield', rubber, 0, 0, 0.038, 0.164, 0.182, 0.023)
    k.add('ring', white, 0, 0.017, 0.065, 0.071, 0.084, 0.058)
    k.add('box', white, 0, -0.018, 0.072, 0.078, 0.062, 0.014)
  } else if (emblem === 'check') {
    k.add('rod', '#143e35', 0, 0, 0, 0.191, 0.044, 0.191, Math.PI / 2)
    k.add('pod', white, -0.036, -0.015, 0.034, 0.028, 0.078, 0.021, 0, 0, 0.78)
    k.add('pod', white, 0.024, 0.009, 0.034, 0.029, 0.12, 0.021, 0, 0, -0.65)
  } else if (emblem === 'calendar' || emblem === 'pass') {
    k.add('soft', white, 0, 0, 0.059, 0.199, 0.147, 0.035)
    k.add('box', graphite, 0, 0.045, 0.082, 0.201, 0.044, 0.015)
    for (let n = -1; n <= 1; n++) k.add('box', paint, n * 0.051, -0.021, 0.082, 0.031, 0.032, 0.015)
  } else if (emblem === 'pen') {
    for (const s of [-1, 1])
      k.add('rod', s < 0 ? brass : white, s * 0.034, 0.072, 0.014, 0.029, 0.127, 0.032)
    k.add('soft', '#532737', 0, 0, 0.027, 0.154, 0.12, 0.042)
  } else {
    k.add('ring', grade === 'junior' ? alloy : brass, 0, 0, 0.023, 0.163, 0.163, 0.182)
    k.add('rod', accent, 0, 0, 0.032, 0.083, 0.046, 0.083, Math.PI / 2)
  }
  return k
}

export function forearm({ paint, shell, accent, outfit }: Look, side: number) {
  const k = new Kit()
  k.add('ball', graphite, 0, 0, 0, 0.247, 0.247, 0.247)
  k.add('rod', alloy, side * 0.116, 0, 0, 0.145, 0.045, 0.145, 0, 0, Math.PI / 2)
  k.add('pod', shell, 0, -0.181, 0, 0.262, 0.304, 0.282)
  k.add('rod', paint, 0, -0.276, 0, 0.266, 0.071, 0.266)
  k.add('pod', outfit === 'manager' ? shell : paint, 0, -0.17, 0, 0.308, 0.335, 0.319)
  k.add('rod', outfit === 'lead' ? shell : accent, 0, -0.302, 0, 0.314, 0.088, 0.326)
  if (outfit === 'manager' && side === 1)
    k.add('soft', graphite, 0, -0.253, 0.164, 0.173, 0.168, 0.08)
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

export function upperArm({ paint, shell, accent, outfit, grade }: Look, side: number) {
  const k = new Kit()
  k.add('ball', graphite, 0, 0, 0, 0.342, 0.342, 0.342)
  k.add('pod', paint, side * 0.044, -0.05, 0, 0.348, 0.335, 0.363)
  k.add('rod', shell, side * 0.211, -0.038, 0, 0.169, 0.046, 0.169, 0, 0, Math.PI / 2)
  k.add('rod', alloy, 0, -0.272, 0, 0.177, 0.238, 0.177)
  k.add('pod', outfit === 'manager' ? shell : paint, side * 0.04, -0.127, 0, 0.34, 0.432, 0.368)
  if (outfit === 'security') {
    k.add('pod', rubber, side * 0.051, -0.037, 0.015, 0.428, 0.26, 0.486)
    k.add('pod', accent, side * 0.048, -0.109, 0.017, 0.441, 0.053, 0.499)
  }
  const stripes = { junior: 1, medior: 1, senior: 2, lead: 3 }[grade]
  for (let n = 0; n < stripes; n++)
    k.add(
      'rod',
      grade === 'junior' ? alloy : grade === 'medior' ? accent : brass,
      side * 0.03,
      -0.29 + n * 0.044,
      0,
      0.359,
      0.019,
      0.386,
    )
  if (grade === 'lead') k.add('pod', brass, side * 0.047, 0.103, 0, 0.285, 0.085, 0.255)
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

export function accessory({ outfit, paint, accent, shell }: Look) {
  if (!['manager', 'review', 'writer'].includes(outfit)) return
  const k = new Kit()
  k.add(
    'soft',
    outfit === 'manager' ? graphite : outfit === 'review' ? '#b3844d' : '#482632',
    0,
    0,
    0,
    0.438,
    0.56,
    0.096,
  )
  if (outfit === 'writer') {
    k.add('soft', shell, 0.012, 0, 0.006, 0.437, 0.515, 0.085)
    k.add('soft', paint, 0, 0, 0.062, 0.439, 0.55, 0.035)
    k.add('box', accent, -0.15, 0, 0.089, 0.018, 0.531, 0.019)
    k.add('box', accent, 0.04, 0.13, 0.089, 0.226, 0.07, 0.018)
    k.add('box', accent, 0.06, -0.256, 0.04, 0.04, 0.16, 0.018)
  } else {
    const tablet = outfit === 'manager'
    k.add('soft', tablet ? '#345467' : shell, 0, 0, 0.051, 0.378, 0.484, 0.028)
    if (!tablet) k.add('soft', alloy, 0, 0.234, 0.08, 0.219, 0.09, 0.059)
    for (let n = 0; n < 3; n++) {
      const y = 0.123 - n * 0.107
      k.add('box', tablet ? shell : alloy, 0.056, y, 0.079, 0.177, 0.018, 0.016)
      if (tablet) k.add('box', accent, -0.115, y, 0.079, 0.04, 0.04, 0.017)
      else {
        k.add('pod', paint, -0.132, y - 0.019, 0.083, 0.021, 0.062, 0.022, 0, 0, 0.79)
        k.add('pod', paint, -0.095, y, 0.083, 0.023, 0.101, 0.023, 0, 0, -0.55)
      }
    }
  }
  k.add('pod', shell, -0.216, -0.101, -0.082, 0.177, 0.23, 0.192)
  for (let n = -1; n <= 1; n++)
    k.add('pod', shell, -0.21, -0.105 + n * 0.073, 0.047, 0.16, 0.068, 0.14)
  return k
}
