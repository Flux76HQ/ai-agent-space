import { useEffect, useMemo } from 'react'
import { CanvasTexture, SRGBColorSpace } from 'three'
import { useLanguage } from '../i18n'
import {
  back,
  meetingX,
  meetingOffset,
  loungeOffset,
  sofas,
  zoneStart,
  type Layout,
} from './layout'

function surface(w: number, h: number) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')!
  const map = new CanvasTexture(canvas)
  map.colorSpace = SRGBColorSpace
  map.anisotropy = 4
  return { ctx, map }
}

function randomSeries(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
}

function skyline(night: boolean, panoramic: boolean) {
  const w = panoramic ? 2560 : 480,
    h = 480
  const { ctx: c, map } = surface(w, h)
  const random = randomSeries(391)
  const sky = c.createLinearGradient(0, 0, 0, h)
  sky.addColorStop(0, night ? '#16223e' : '#76badc')
  sky.addColorStop(0.55, night ? '#445782' : '#cceaf0')
  sky.addColorStop(1, night ? '#d68878' : '#ffe2ab')
  c.fillStyle = sky
  c.fillRect(0, 0, w, h)
  const circle = (x: number, y: number, r: number, color: string) => {
    c.fillStyle = color
    c.beginPath()
    c.arc(x, y, r, 0, Math.PI * 2)
    c.fill()
  }
  if (night)
    for (let i = 0; i < w / 8; i++)
      circle(random() * w, random() * 260, random() * 2 + 0.4, '#ffe7c4')
  c.shadowColor = night ? '#ffe6ae' : '#fff7c3'
  c.shadowBlur = 50
  if (panoramic) circle(w * 0.27, 124, night ? 43 : 62, night ? '#ffe9ba' : '#fffae0')
  c.shadowBlur = 0
  if (!night)
    for (let i = 0; i < w / 270; i++) {
      const x = random() * w,
        y = 80 + random() * 109
      for (let j = 0; j < 5; j++)
        circle(x + j * 32, y + 8 * Math.cos(j * 1.57), 22 + random() * 18, '#ffffffab')
    }
  for (let layer = 0; layer < 3; layer++) {
    let x = -35
    while (x < w) {
      const span = 56 + random() * 64,
        y = 174 + layer * 63 + random() * 103
      const roof = 24 + random() * 48
      const wall = (night ? ['#384263', '#282f4a', '#171f35'] : ['#98b8c5', '#698f9e', '#52596a'])[
        layer
      ]
      c.fillStyle = wall
      c.fillRect(x, y, span, h - y)
      if (random() > 0.48) {
        c.beginPath()
        c.moveTo(x, y + 1)
        c.lineTo(x + span * 0.5, y - roof)
        c.lineTo(x + span, y + 1)
        c.fill()
      } else {
        for (let i = 0; i < 4; i++)
          c.fillRect(
            x + span * 0.1 * i,
            y - roof * 0.25 * i,
            span * (1 - 0.2 * i),
            roof * 0.25 * i + 2,
          )
      }
      c.fillRect(x + span * 0.75, y - roof * 0.7, 9, roof)
      for (let j = 0; j < 3; j++)
        for (let row = 0; row < 5; row++) {
          const lit = random() > 0.55
          c.fillStyle = night ? (lit ? '#ffd898' : '#4b5574') : lit ? '#e5efdd' : '#a7cedc'
          c.fillRect(x + span * (0.115 + j * 0.29), y + 14 + row * 43, span * 0.16, 25)
        }
      x += span + 4
    }
  }
  c.fillStyle = '#ffffff19'
  for (let x = 0; x < w; x += 360) {
    c.beginPath()
    c.moveTo(x, 0)
    c.lineTo(x + 51, 0)
    c.lineTo(x - 180, h)
    c.lineTo(x - 235, h)
    c.fill()
  }
  return map
}

export function City({
  night,
  end,
  width,
  side = false,
}: {
  night: boolean
  end: number
  width: number
  side?: boolean
}) {
  const texture = useMemo(() => skyline(night, side), [night, side])
  useEffect(() => () => texture.dispose(), [texture])
  if (side)
    return (
      <mesh position={[-width / 2 - 0.07, 2.72, (end + back) / 2]} rotation={[0, Math.PI / 2, 0]}>
        <planeGeometry args={[end - back, 2.77]} />
        <meshBasicMaterial map={texture} />
      </mesh>
    )
  return [-8.29, 8.29].map((x) => (
    <mesh key={x} position={[x, 2.36, back + 0.113]} scale={[Math.sign(x), 1, 1]}>
      <planeGeometry args={[2.02, 2.37]} />
      <meshBasicMaterial map={texture} />
    </mesh>
  ))
}

function landscape() {
  const { ctx: c, map } = surface(640, 396)
  const sky = c.createLinearGradient(0, 0, 0, 290)
  sky.addColorStop(0, '#ef764c')
  sky.addColorStop(1, '#ffdaa1')
  c.fillStyle = sky
  c.fillRect(0, 0, 640, 396)
  c.fillStyle = '#ffe8b9'
  c.beginPath()
  c.arc(380, 145, 79, 0, Math.PI * 2)
  c.fill()
  for (const [i, color] of ['#d06d54', '#925059', '#486071', '#264957'].entries()) {
    c.fillStyle = color
    c.beginPath()
    c.moveTo(0, 396)
    for (let x = 0; x <= 640; x += 5)
      c.lineTo(x, 182 + i * 41 + Math.sin(x * 0.013 + 2 * i) * 38 + Math.sin(x * 0.037 + i) * 12)
    c.lineTo(640, 396)
    c.fill()
  }
  for (const x of [80, 113, 174, 475, 519, 576]) {
    const y = 189 + Math.cos(x) * 52
    for (let i = 0; i < 6; i++) {
      c.beginPath()
      c.moveTo(x, y + i * 24)
      c.lineTo(x - 15 - i * 6, y + 69 + i * 24)
      c.lineTo(x + 15 + i * 6, y + 69 + i * 24)
      c.fill()
    }
  }
  return map
}

export function Prints() {
  const texture = useMemo(landscape, [])
  useEffect(() => () => texture.dispose(), [texture])
  return [0, 1].map((i) => (
    <mesh key={i} position={[3.99 + i * 1.45, 3.13, back + 0.122]}>
      <planeGeometry
        args={[0.92, 1.14]}
        onUpdate={(g) => {
          const uv = g.getAttribute('uv')
          for (let j = 0; j < uv.count; j++) uv.setX(j, (j % 2) * 0.46 + i * 0.54)
          uv.needsUpdate = true
        }}
      />
      <meshLambertMaterial map={texture} />
    </mesh>
  ))
}

function oakFloor(width: number, depth: number, night: boolean) {
  const scale = 96
  const { ctx: c, map } = surface(Math.min(3072, width * scale), Math.min(3072, depth * scale))
  const random = randomSeries(76)
  c.scale(c.canvas.width / width, c.canvas.height / depth)
  c.fillStyle = '#936949'
  c.fillRect(0, 0, width, depth)
  const plank = depth / Math.ceil(depth / 0.49)
  for (let row = 0; row < depth / plank; row++) {
    const y = row * plank
    for (let x = -random() * 3; x < width;) {
      const length = 3.5 + random() * 1.8
      const color = c.createLinearGradient(x, y, x + length, y + 0.32)
      const hue = 27 + random() * 8
      const light = 68 + random() * 10
      color.addColorStop(0, `hsl(${hue} 53% ${light}%)`)
      color.addColorStop(1, `hsl(${hue + 3} 58% ${light + 4}%)`)
      c.fillStyle = color
      c.fillRect(x + 0.009, y + 0.009, length - 0.009, plank - 0.009)
      c.fillStyle = '#fff7d953'
      c.fillRect(x + 0.009, y + 0.012, length - 0.009, 0.013)
      for (let i = 0; i < 11; i++) {
        const u = x + 0.05 + random() * length * 0.65,
          v = y + 0.04 + random() * (plank - 0.08)
        c.strokeStyle = i % 2 ? '#783f271c' : '#fff5ba42'
        c.lineWidth = 0.005 + random() * 0.013
        c.beginPath()
        c.moveTo(u, v)
        c.quadraticCurveTo(u + 0.44, v + 0.046, u + random() * length * 0.3, v)
        c.stroke()
      }
      x += length
    }
  }
  const shade = c.createLinearGradient(0, 0, 0, 2.9)
  shade.addColorStop(0, '#45213a88')
  shade.addColorStop(1, '#45213a00')
  c.fillStyle = shade
  c.fillRect(0, 0, width, 3)
  const edge = c.createLinearGradient(0, 0, 2.4, 0)
  edge.addColorStop(0, '#4f2e387a')
  edge.addColorStop(1, '#4f2e3800')
  c.fillStyle = edge
  c.fillRect(0, 0, 2.5, depth)
  if (!night) {
    c.fillStyle = '#fff2a949'
    for (let j = 0; j < depth; j += 1.79) {
      c.beginPath()
      c.moveTo(0.6, j)
      c.lineTo(5, j - 1.7)
      c.lineTo(5, j - 0.17)
      c.lineTo(0.6, j + 1.53)
      c.fill()
    }
  }
  return map
}

function floorShading(room: Layout, night: boolean) {
  const width = Math.max(room.width, room.wingWidth)
  const depth = room.end - back
  const { ctx: c, map } = surface(1024, Math.min(2048, depth * 54))
  c.scale(c.canvas.width / width, c.canvas.height / depth)
  c.translate(width / 2, -back)
  function pool(x: number, z: number, w: number, h: number, ink: string) {
    c.save()
    c.translate(x, z)
    c.scale(w, h)
    const fade = c.createRadialGradient(0, 0, 0.05, 0, 0, 1)
    fade.addColorStop(0, ink)
    fade.addColorStop(1, ink.slice(0, 7) + '00')
    c.fillStyle = fade
    c.fillRect(-1, -1, 2, 2)
    c.restore()
  }
  const shade = '#351c3188'
  for (const table of room.tables)
    pool(table.x, table.z, table.radius + 0.98, table.radius + 0.98, shade)
  for (let i = 0; i < room.deskCount; i++) {
    const { x, z } = room.stations[i]
    pool(x, z + 0.32, 2.4, 1.25, shade)
    pool(x + 0.22, z - 0.62, 1.04, 0.94, shade)
    for (const s of [-1, 1]) pool(x + s * 1.06, z + 0.41, 0.62, 0.94, shade)
  }
  for (let row = 0; row < room.meetingCount; row++) {
    const start = zoneStart(room, row)
    const x = meetingX + meetingOffset(room, row)
    pool(x, start + 3.18, 3.4, 2.33, shade)
    for (let j = -1; j <= 1; j++) {
      for (const s of [-1, 1]) pool(x + 1.62 * j, start + 3.18 + s * 1.4, 0.78, 0.84, shade)
    }
    if (row >= room.loungeCount) continue
    const offset = loungeOffset(room, row)
    for (const sofa of sofas) {
      const center = sofa + offset
      for (let j = -1; j <= 1; j++) pool(center + j * 1.55, start + 5.13, 0.93, 0.88, shade)
      pool(center, start + 1.59, 3.09, 1.44, shade)
      pool(center, start + 3.7, 1.5, 0.81, shade)
    }
    if (night) pool(offset + 9.18, start + 4.4, 1.2, 2.5, '#ffb7439c')
  }
  for (const x of [-8.9, -4.61, 4.7, 8.9]) pool(x, back + 0.72, 2.6, 1.23, shade)
  return map
}

function RoomSigns({ room, rest }: { room: Layout; rest: boolean }) {
  const { t } = useLanguage()
  const texture = useMemo(() => {
    const { ctx, map } = surface(480, 96)
    ctx.fillStyle = '#fff1d9'
    ctx.fillRect(0, 0, 480, 96)
    ctx.font = 'bold 50px "Segoe UI", sans-serif'
    ctx.textAlign = 'center'
    ctx.fillStyle = rest ? '#305447' : '#743c2d'
    ctx.fillText(rest ? t.breakRoom : t.meetingRoom, 240, 65, 444)
    return map
  }, [rest, t])
  useEffect(() => () => texture.dispose(), [texture])
  return Array.from({ length: rest ? room.loungeCount : room.meetingCount }, (_, i) => (
    <mesh
      key={i}
      position={[
        rest ? loungeOffset(room, i) + 0.74 : meetingOffset(room, i) - 6.56,
        2.14,
        zoneStart(room, i) + 0.08,
      ]}
    >
      <planeGeometry args={[3.84, 0.768]} />
      <meshLambertMaterial map={texture} />
    </mesh>
  ))
}

export function Floor({ room, night }: { room: Layout; night: boolean }) {
  const depth = room.end - back
  const workDepth = room.workEnd - back
  const wood = useMemo(() => oakFloor(room.width, workDepth, night), [room.width, workDepth, night])
  const shade = useMemo(() => floorShading(room, night), [room, night])
  useEffect(() => () => wood.dispose(), [wood])
  useEffect(() => () => shade.dispose(), [shade])
  return (
    <>
      <RoomSigns room={room} rest />
      <RoomSigns room={room} rest={false} />
      <mesh
        position={[0, 0, (room.workEnd + back) / 2]}
        rotation={[-Math.PI / 2, 0, 0]}
        receiveShadow
      >
        <planeGeometry args={[room.width, workDepth]} />
        <meshLambertMaterial map={wood} />
      </mesh>
      <mesh position={[0, 0.108, (room.end + back) / 2]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[Math.max(room.width, room.wingWidth), depth]} />
        <meshBasicMaterial transparent depthWrite={false} map={shade} />
      </mesh>
    </>
  )
}
