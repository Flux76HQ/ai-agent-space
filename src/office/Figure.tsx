import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { Group, MathUtils } from 'three'
import type { Look } from '../people'
import type { State } from '../events'
import { bake, Enamel } from './kit'
import { seat, stationary, type Place } from './layout'
import { accessory, chassis, forearm, helmet, shin, thigh, upperArm } from './robot'
import { Visor } from './Visor'
import { Walker } from './walk'

const upperLeg = bake(thigh)

interface Props {
  appearance: Look
  index: number
  state: State
  reduced: boolean
  place: Place
  home: Place
  visitor?: boolean
  preview?: boolean
  onClick: () => void
}

export function Figure({
  appearance,
  index,
  state,
  reduced,
  place,
  home,
  visitor,
  preview,
  onClick,
}: Props) {
  const group = useRef<Group>(null),
    body = useRef<Group>(null),
    head = useRef<Group>(null)
  const [walker] = useState(() => new Walker(state.kind === 'handoff' ? home : place))
  const { shell, torso, boot, limbs, prop } = useMemo(() => {
    const item = accessory(appearance)
    const limbs = [-1, 1].map((side) => ({
      side,
      arm: bake(upperArm(appearance, side)),
      forearm: bake(forearm(appearance, side)),
      hip: new Group(),
      knee: new Group(),
      shoulder: new Group(),
      elbow: new Group(),
    }))
    return {
      prop: item ? bake(item) : undefined,
      limbs,
      shell: bake(helmet(appearance)),
      torso: bake(chassis(appearance)),
      boot: bake(shin(appearance)),
    }
  }, [appearance])
  useEffect(
    () => () => {
      shell.dispose()
      torso.dispose()
      boot.dispose()
      prop?.dispose()
      for (const { arm, forearm } of limbs) {
        arm.dispose()
        forearm.dispose()
      }
    },
    [shell, torso, boot, limbs, prop],
  )
  const stopped = stationary.has(state.kind)
  const animate = !reduced && !stopped
  const waiting = state.kind === 'waiting',
    thinking = state.kind === 'thinking'
  const gl = useThree((s) => s.gl)
  useLayoutEffect(() => {
    gl.shadowMap.needsUpdate = true
    return () => {
      gl.shadowMap.needsUpdate = true
    }
  }, [gl, state.kind, index, appearance])
  const holding = useRef<Group>(null)
  useFrame(({ clock }, delta) => {
    const g = group.current!
    const t = clock.elapsedTime * 3 * appearance.rhythm + index
    const dt = Math.min(0.1, delta)
    const previousSeat = walker.seated
    const walking = walker.moving
    if (!visitor && !stopped) walker.advance(place, dt, !animate)
    const moving = !visitor && animate && walker.moving
    const shadowTick =
      Math.floor(clock.elapsedTime * 12) !== Math.floor((clock.elapsedTime - delta) * 12)
    if ((moving && shadowTick) || (walking && !walker.moving) || previousSeat !== walker.seated)
      gl.shadowMap.needsUpdate = true
    const stride = moving ? Math.sin(walker.stride) * (1 - walker.seated) : 0
    const sit = visitor ? 0 : walker.seated
    if (preview) {
      g.position.set(0, 0.01, 0)
    } else if (visitor) {
      const origin = seat(index)
      g.position.set(origin.x + 1.48, 0.07, origin.z - 0.74)
      g.rotation.y = -0.95
    } else {
      const scale = stopped
        ? g.scale.x
        : state.kind === 'idle' || state.kind === 'meeting'
          ? 0.86
          : 1
      g.scale.setScalar(reduced ? scale : MathUtils.damp(g.scale.x, scale, 7, dt))
      // Seat the hips on the cushion and let the knees clear its front edge.
      const seatHeight = walker.lounge ? 0.89 : 0.84
      const lift = (seatHeight - 0.65 * g.scale.x - 0.07) * sit
      g.position.set(walker.position.x, 0.07 + 0.095 * Math.abs(stride) + lift, walker.position.z)
      g.rotation.y = walker.yaw
      if (walker.lounge && sit) g.translateZ((walker.lounge === 'sofa' ? 0.47 : 0.29) * sit)
    }
    body.current!.position.y = animate ? 0.021 * Math.sin(t) : 0
    body.current!.rotation.z = stride * 0.052
    const typing = !preview && (state.kind === 'working' || state.kind === 'tool')
    const meeting = state.kind === 'meeting'
    const gesture = animate && meeting ? Math.sin(t) : 0
    const nod = animate ? Math.sin(t * 0.64) : 0
    head.current!.rotation.set(
      (preview
        ? -0.025
        : state.kind === 'idle'
          ? 0.09
          : thinking
            ? -0.31
            : typing
              ? -0.06
              : -0.17) +
        nod * 0.048,
      moving || preview ? 0 : 0.18 + gesture * 0.22 + nod * 0.078,
      thinking ? 0.18 + nod * 0.09 : waiting ? -0.09 : gesture * 0.075,
    )
    const hold = !!prop && (preview || (!moving && (state.kind === 'idle' || waiting)))
    if (holding.current) holding.current.visible = hold
    for (const { hip, knee, shoulder, elbow, side } of limbs) {
      hip.rotation.x = -1.42 * sit - side * stride * 0.62
      knee.rotation.x = 1.31 * sit + Math.max(0, side * stride) * 0.48
      if (hold && side === -1) {
        shoulder.rotation.set(-0.29, 0, -0.216)
        elbow.rotation.set(-0.84, 0.363, 0.28)
        continue
      }
      if (preview) {
        const greet = appearance.outfit === 'lead' && side === 1
        shoulder.rotation.set(-0.108, 0, side * (greet ? 0.446 : 0.216))
        elbow.rotation.set(greet ? -1.39 : -0.28, 0, greet ? 0.68 : -side * 0.28)
        continue
      }
      const wave = waiting && side === 1 && !moving
      const ponder = thinking && side === -1 && !moving
      const tap = typing && animate ? side * 0.14 * Math.sin(t * 4) : 0
      shoulder.rotation.set(
        moving
          ? side * stride * 0.52
          : wave
            ? 0
            : ponder
              ? -0.91
              : typing || meeting
                ? -0.66
                : -0.36,
        moving || wave ? 0 : -side * 0.24,
        wave ? 2.1 : side * 0.13,
      )
      elbow.rotation.set(
        moving
          ? -0.35
          : wave
            ? 0
            : ponder
              ? -1.78
              : typing
                ? -0.93 + tap
                : meeting
                  ? -1.29 - gesture * 0.24
                  : -0.87,
        0,
        wave ? 0.69 + (animate ? 0.19 * Math.sin(t * 1.7) : 0) : 0,
      )
    }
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
      {limbs.map(({ side, hip, knee }) => (
        <primitive key={side} object={hip} position={[side * 0.208, 0.82, 0]}>
          <Enamel shape={upperLeg} />
          <primitive object={knee} position={[0, -0.36, 0]}>
            <Enamel shape={boot} />
          </primitive>
        </primitive>
      ))}
      <group ref={body}>
        <Enamel shape={torso} cloth />
        {prop && (
          <group ref={holding} position={[-0.514, 0.984, 0.703]} rotation={[-0.114, -0.136, 0.133]}>
            <Enamel shape={prop} />
          </group>
        )}
        <group
          ref={head}
          position={[0, 2.154, 0.043]}
          scale={[appearance.width, appearance.height, 1]}
        >
          <Enamel shape={shell} />
          <Visor appearance={appearance} kind={state.kind} index={index} animate={animate} />
        </group>
        {limbs.map(({ side, shoulder, elbow, arm, forearm }) => (
          <primitive key={side} object={shoulder} position={[side * 0.455, 1.412, 0]}>
            <Enamel shape={arm} />
            <primitive object={elbow} position={[0, -0.393, 0]}>
              <Enamel shape={forearm} />
            </primitive>
          </primitive>
        ))}
      </group>
    </group>
  )
}
