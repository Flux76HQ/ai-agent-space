import { useMemo, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import { type Group, MathUtils } from 'three'
import { look } from '../people'
import type { State } from '../events'
import { Kit, Model } from './kit'
import { seat, stationary, type Place } from './layout'
import { Walker } from './walk'

function person(id: string) {
  const { hair, skin, shirt, style } = look(id)
  const k = new Kit()
  k.add('soft', shirt, 0, 1.13, 0, 0.85, 0.89, 0.69)
  k.add('rod', '#fff8e1', 0, 1.54, 0, 0.5, 0.09, 0.5)
  k.add('soft', skin, 0, 1.99, 0, 1.03, 0.95, 0.92)
  k.add('soft', hair, 0, 2.31, -0.05, 1.13, 0.45, 1.02)
  k.add('ball', hair, 0, 2.44, -0.05, 1.12, 0.4, 1)
  k.add('soft', hair, 0, 2, -0.34, 1.09, style % 2 === 1 ? 1.06 : 0.7, 0.39)
  for (const sign of [-1, 1]) {
    const x = sign * 0.22
    k.add('ball', skin, sign * 0.522, 1.94, 0, 0.19, 0.26, 0.19)
    k.add('ball', '#291f26', x, 2, 0.462, 0.103, 0.152, 0.042)
    k.add('ball', '#fff9ef', x - 0.017, 2.035, 0.482, 0.032, 0.039, 0.02)
    k.add('ball', '#db7556', sign * 0.33, 1.868, 0.456, 0.135, 0.065, 0.025)
    k.add('soft', hair, sign * 0.489, 2.16, -0.06, 0.14, 0.47, 0.63)
    if (style % 3 === 0) k.add('ring', '#392934', x, 2, 0.49, 0.396, 0.37, 0.38)
    if (style === 2 || style === 4) k.add('soft', '#354152', sign * 0.595, 1.99, -0.01, 0.24, 0.39, 0.38)
    if (style === 3 || style === 5) k.add('ball', hair, sign * 0.473, 1.9, -0.22, 0.31, 0.94, 0.63)
  }
  k.add('ball', '#873e32', 0, 1.784, 0.462, 0.135, 0.039, 0.025)
  if (style % 3 === 0) k.add('box', '#392934', 0, 2, 0.49, 0.115, 0.04, 0.04)
  if (style === 1 || style === 5) k.add('ball', hair, 0.15, 2.61, -0.18, 0.64, 0.59, 0.68)
  if (style === 2 || style === 4) k.add('ring', '#354152', 0, 2.13, -0.04, 1.34, 1.24, 1.44)
  for (let i = 0; i < 3; i++)
    k.add('ball', hair, -0.36 + 0.31 * i, 2.36, 0.39, 0.48, 0.48 - i * 0.068, 0.33, 0, 0, 0.44)
  if (style === 6) {
    k.add('ball', shirt, 0, 2.49, -0.04, 1.22, 0.62, 1.13)
    k.add('soft', shirt, 0, 2.42, 0.42, 1.09, 0.106, 0.57)
  }
  return k
}

const leg = new Kit()
leg.add('soft', '#324157', 0, -0.31, 0, 0.34, 0.62, 0.43)
leg.add('soft', '#fff5d7', 0, -0.622, 0.079, 0.37, 0.245, 0.58)
function arm(id: string, raised: boolean, thinking: boolean) {
  const { shirt, skin } = look(id),
    k = new Kit()
  const y = raised ? 0.51 : thinking ? 0.03 : -0.15
  k.add('soft', shirt, 0, y, raised ? 0 : 0.19, 0.31, raised ? 1.14 : 0.32, raised ? 0.33 : 0.56)
  k.add('ball', skin, 0, raised ? 1.2 : thinking ? 0.27 : -0.16, raised ? 0 : 0.54, 0.33, 0.39, 0.35)
  if (raised) k.add('ball', skin, -0.145, 1.17, 0.08, 0.18, 0.25, 0.16)
  return k
}

interface Props {
  id: string
  index: number
  state: State
  reduced: boolean
  place: Place
  home: Place
  visitor?: boolean
  onClick: () => void
}
export function Figure({ id, index, state, reduced, place, home, visitor, onClick }: Props) {
  const group = useRef<Group>(null),
    body = useRef<Group>(null),
    leftLeg = useRef<Group>(null),
    rightLeg = useRef<Group>(null),
    a = useRef<Group>(null),
    b = useRef<Group>(null)
  const [walker] = useState(() => new Walker(state.kind === 'handoff' ? home : place))
  const figure = useMemo(() => person(id), [id])
  const [walking, setWalking] = useState(false)
  const waiting = !walking && state.kind === 'waiting',
    thinking = !walking && state.kind === 'thinking'
  const armL = useMemo(() => arm(id, false, thinking), [id, thinking])
  const armR = useMemo(() => arm(id, waiting, false), [id, waiting])
  useFrame(({ clock, gl }, delta) => {
    const g = group.current!
    const t = clock.elapsedTime * 3 + index
    const stopped = stationary.has(state.kind)
    const animate = !reduced && !stopped
    const dt = Math.min(0.1, delta)
    const previousSeat = walker.seated
    if (!visitor && !stopped) walker.advance(place, dt, reduced)
    const moving = !visitor && animate && walker.moving
    if (moving !== walking) setWalking(moving)
    if (moving || walking || previousSeat !== walker.seated) gl.shadowMap.needsUpdate = true
    const stride = moving ? Math.sin(walker.stride) * (1 - walker.seated) : 0
    const sit = visitor ? 0 : walker.seated
    if (visitor) {
      const origin = seat(index)
      g.position.set(origin.x + 1.48, 0.07, origin.z - 0.74)
      g.rotation.y = -0.95
    } else {
      g.position.set(walker.position.x, 0.07 + 0.095 * Math.abs(stride) + 0.125 * sit, walker.position.z)
      g.rotation.y = walker.yaw
      const scale = stopped ? g.scale.x : state.kind === 'idle' || state.kind === 'meeting' ? 0.86 : 1
      g.scale.setScalar(reduced ? scale : MathUtils.damp(g.scale.x, scale, 7, dt))
    }
    leftLeg.current!.rotation.x = -1.25 * sit + stride * 0.67
    rightLeg.current!.rotation.x = -1.25 * sit - stride * 0.67
    body.current!.position.y = animate ? 0.021 * Math.sin(t) : 0
    body.current!.rotation.z = moving
      ? stride * 0.045
      : animate && thinking
        ? 0.115 * Math.sin(t * 0.58)
        : 0
    const typing = animate && (state.kind === 'working' || state.kind === 'tool')
    const gesture = animate && state.kind === 'meeting' ? 0.18 * Math.sin(t) : 0
    a.current!.rotation.x = moving ? 0.94 - stride * 0.61 : typing ? 0.235 * Math.sin(t * 4) : gesture
    b.current!.rotation.x = moving ? 0.94 + stride * 0.61 : typing ? -0.235 * Math.sin(t * 4) : 0
    b.current!.rotation.z = waiting ? -0.47 + (animate ? 0.12 * Math.sin(t) : 0) : 0
  })
  return (
    <group
      ref={group}
      scale={visitor ? 0.64 : 1}
      onClick={(e) => {
        if (e.delta < 5) {
          e.stopPropagation()
          onClick()
        }
      }}
    >
      <group position={[-0.205, 0.8, 0]} ref={leftLeg}>
        <Model kit={leg} />
      </group>
      <group position={[0.205, 0.8, 0]} ref={rightLeg}>
        <Model kit={leg} />
      </group>
      <group ref={body}>
        <Model kit={figure} />
        <group ref={a} position={[-0.44, 1.43, 0]}>
          <Model kit={armL} />
        </group>
        <group ref={b} position={[0.44, 1.43, 0]}>
          <Model kit={armR} />
        </group>
      </group>
    </group>
  )
}
