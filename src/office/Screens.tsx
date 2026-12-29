import { useEffect, useMemo } from 'react'
import { CanvasTexture, SRGBColorSpace } from 'three'
import type { Agent, OfficeView } from '../events'
import { t, describe } from '../nl'
import { back, seat } from './studio'

function display(width: number, height: number) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#192d35'
  ctx.fillRect(0, 0, width, height)
  ctx.textAlign = 'center'
  const texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace
  texture.anisotropy = 4
  return { ctx, texture }
}
export function Board({ totals }: { totals: OfficeView['totals'] }) {
  const { done, running, failed, waiting } = totals ?? {}
  const texture = useMemo(() => {
    const { ctx, texture } = display(1024, 512)
    ctx.font = 'bold 61px Segoe UI, sans-serif'
    ctx.fillStyle = '#fff6dd'
    ctx.fillText(t.today.toUpperCase(), 512, 96)
    ctx.fillStyle = '#44565c'
    ctx.fillRect(42, 138, 940, 4)
    t.totals.forEach((title, i) => {
      const x = 131 + i * 254
      ctx.font = 'bold 148px Segoe UI, sans-serif'
      ctx.fillStyle = ['#8defb6', '#a3d6ff', '#ff8070', '#ffd26d'][i]
      ctx.fillText(String([done, running, failed, waiting][i] ?? '–'), x, 330)
      ctx.fillStyle = '#faf6e8'
      ctx.font = '600 48px Segoe UI, sans-serif'
      ctx.fillText(title, x, 422, 237)
    })
    return texture
  }, [done, running, failed, waiting])
  useEffect(() => () => texture.dispose(), [texture])
  return (
    <mesh position={[0, 2.78, back + 0.25]}>
      <planeGeometry args={[5.11, 2.57]} />
      <meshBasicMaterial map={texture} />
    </mesh>
  )
}

export function Monitor({
  agent,
  index,
  onClick,
}: {
  agent: Agent
  index: number
  onClick: () => void
}) {
  const { x, z } = seat(index)
  const state = agent.state
  const task = agent.task
  const label = describe(state)
  const off = state.kind === 'offline'
  const lamp = off
    ? '#423f3d'
    : state.kind === 'error'
      ? '#ff3326'
      : state.kind === 'waiting'
        ? '#ffb20b'
        : state.kind === 'unknown' || state.kind === 'stale'
          ? '#9a9a9a'
          : '#fff2a3'
  const texture = useMemo(() => {
    const { ctx, texture } = display(512, 310)
    if (!off) {
      ctx.fillStyle = lamp
      ctx.font = 'bold 42px Segoe UI, sans-serif'
      ctx.fillText(label, 256, 70, 478)
      ctx.fillStyle = '#ffffff'
      if (task) {
        const words = task.split(' ')
        const half = Math.ceil(words.length / 2)
        ctx.font = 'bold 52px Segoe UI, sans-serif'
        ctx.fillText(words.slice(0, half).join(' '), 256, 159, 478)
        ctx.fillText(words.slice(half).join(' '), 256, 226, 478)
      }
      ctx.fillStyle = '#6f9393'
      ctx.fillRect(47, 270, 418, 8)
    }
    return texture
  }, [label, task, lamp, off])
  useEffect(() => () => texture.dispose(), [texture])
  return (
    <group position={[x, 0, z]}>
      <mesh position={[-0.56, 1.69, 0.715]} rotation={[-0.12, 0, 0]}>
        <planeGeometry args={[1.11, 0.675]} />
        <meshBasicMaterial map={texture} />
      </mesh>
      <mesh position={[1.28, 2.14, 0.73]}>
        <sphereGeometry args={[0.144, 14, 10]} />
        <meshBasicMaterial color={lamp} />
      </mesh>
      <mesh
        position={[0, 1, 0]}
        onClick={(e) => {
          if (e.delta < 5) {
            e.stopPropagation()
            onClick()
          }
        }}
      >
        <boxGeometry args={[3, 2, 2.2]} />
        <meshBasicMaterial visible={false} />
      </mesh>
    </group>
  )
}
