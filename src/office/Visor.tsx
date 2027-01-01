import { useEffect, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import { BufferGeometry, CanvasTexture, Float32BufferAttribute, SRGBColorSpace } from 'three'
import type { State } from '../events'
import type { Look } from '../people'

function faceplate() {
  const vertices: number[] = [],
    uv: number[] = [],
    faces: number[] = []
  const steps = 48
  const squircle = (n: number) => Math.sign(n) * Math.abs(n) ** 0.71
  const radii = [0, 0.16, 0.32, 0.48, 0.64, 0.8, 0.9, 0.96, 1, 1.025, 1.035, 1.035]
  radii.forEach((r, band) => {
    const z = r <= 1 ? 0.627 - 0.145 * r * r : [0.46, 0.42, 0.23][band - 9]
    for (let i = 0; i < steps; i++) {
      const angle = (2 * Math.PI * i) / steps
      const x = r * squircle(Math.cos(angle)),
        y = r * squircle(Math.sin(angle))
      vertices.push(0.546 * x * (1 + 0.036 * y), 0.358 * y - 0.032, z)
      uv.push(0.5 + x * 0.468, 0.5 + y * 0.468)
      if (band === 0) continue
      const a = (band - 1) * steps + i,
        b = (band - 1) * steps + ((i + 1) % steps)
      faces.push(a, a + steps, b + steps, a, b + steps, b)
    }
  })
  const g = new BufferGeometry()
  g.setAttribute('position', new Float32BufferAttribute(vertices, 3))
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2))
  g.setIndex(faces)
  g.computeVertexNormals()
  return g
}

const lens = faceplate()

function expression(appearance: Look, kind: State['kind']) {
  const canvas = document.createElement('canvas')
  canvas.width = 1024
  canvas.height = 336
  const c = canvas.getContext('2d')!
  const { eyes, light } = appearance
  const thinking = kind === 'thinking',
    waiting = kind === 'waiting',
    error = kind === 'error'
  const tint = error ? '#ff987f' : light
  const oval = (x: number, y: number, w: number, h: number, color: string) => {
    c.fillStyle = color
    c.beginPath()
    c.ellipse(x, y, w, h, 0, 0, 2 * Math.PI)
    c.fill()
  }
  const line = (
    color: string,
    weight: number,
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    x2: number,
    y2: number,
  ) => {
    c.strokeStyle = color
    c.lineWidth = weight
    c.lineCap = 'round'
    c.beginPath()
    c.moveTo(x0, y0)
    c.quadraticCurveTo(x1, y1, x2, y2)
    c.stroke()
  }
  for (const closed of [false, true]) {
    c.save()
    c.translate(closed ? 512 : 0, 0)
    const glass = c.createLinearGradient(0, 0, 48, 336)
    glass.addColorStop(0, '#445669')
    glass.addColorStop(0.47, '#111e2b')
    glass.addColorStop(0.8, '#182637')
    glass.addColorStop(1, '#37435a')
    c.fillStyle = glass
    c.fillRect(0, 0, 512, 336)
    c.fillStyle = 'rgba(194,231,255,.11)'
    c.beginPath()
    c.moveTo(20, 180)
    c.quadraticCurveTo(155, 42, 495, 73)
    c.lineTo(512, 0)
    c.lineTo(0, 0)
    c.fill()
    line('#94a7b9', 6, 63, 102, 91, 45, 180, 39)
    for (const side of [-1, 1]) {
      const x = 256 + side * 103 + (thinking ? 16 : 0)
      const y = thinking ? 142 : 165
      const w = [27, 35, 28, 32][eyes]
      const h = [54, 44, 51, 39][eyes] + (waiting ? 5 : 0)
      const brow = error ? -20 : waiting ? 16 : eyes === 2 ? 10 : 0
      line(tint, 10, x - 32, 84 - side * brow, x, eyes === 0 ? 66 : 74, x + 32, 81 + side * brow)
      c.shadowColor = tint
      c.shadowBlur = 16
      if (closed || kind === 'idle') {
        line(tint, 19, x - 31, y, x, y + (kind === 'idle' ? 37 : 5), x + 31, y)
      } else {
        oval(x, y, w, h, tint)
        if (eyes === 1 || eyes === 3 || waiting) {
          oval(x + 3, y + 7, w * 0.6, h * 0.62, '#1b3445')
        }
        oval(x - 7, y - 15, 10, 12, '#ffffff')
      }
      c.shadowBlur = 0
      oval(256 + side * 160, 222, 23, 9, '#ff947e')
    }
    if (thinking || waiting) oval(256, 236, 14, thinking ? 9 : 18, tint)
    else
      line(
        tint,
        12,
        222,
        231,
        256,
        error ? 201 : kind === 'unknown' || kind === 'stale' ? 231 : 264,
        290,
        231,
      )
    c.restore()
  }
  const texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace
  texture.repeat.x = 0.5
  texture.anisotropy = 4
  return texture
}

export function Visor({
  appearance,
  kind,
  animate,
  index,
}: {
  appearance: Look
  kind: State['kind']
  animate: boolean
  index: number
}) {
  const texture = useMemo(() => expression(appearance, kind), [appearance, kind])
  useEffect(() => () => texture.dispose(), [texture])
  useFrame(({ clock }) => {
    texture.offset.x =
      animate && (clock.elapsedTime + index * 1.31) % (3.9 + appearance.eyes * 0.45) < 0.13
        ? 0.5
        : 0
  })
  return (
    <mesh geometry={lens}>
      <meshStandardMaterial
        map={texture}
        emissiveMap={texture}
        emissive="#ffffff"
        emissiveIntensity={0.87}
        metalness={0.68}
        roughness={0.24}
        envMapIntensity={0.12}
      />
    </mesh>
  )
}
