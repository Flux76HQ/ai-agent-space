import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { ContactShadows, OrbitControls } from '@react-three/drei'
import {
  Fragment,
  memo,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ComponentRef,
  type RefObject,
} from 'react'
import { Group, MathUtils, OrthographicCamera, PCFShadowMap, PMREMGenerator, Vector3 } from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { Gauge, Maximize, Minus, Plus, RotateCcw, RotateCw, Tags } from 'lucide-react'
import type { Agent, OfficeView } from '../events'
import { look, type Look, type Table, type Uniform } from '../people'
import { useLanguage } from '../i18n'
import { Status } from '../Status'
import { Board, Monitor } from './Screens'
import { City, Floor, Prints } from './Interior'
import { Model } from './kit'
import { Figure } from './Figure'
import type { CameraView } from './camera'
import { lamps, rear, studio, windows } from './studio'
import {
  back,
  deskPlace,
  layout,
  loungeOffset,
  loungePlace,
  meetingPlace,
  reserve,
  stationary,
  zoneStart,
} from './layout'

interface Props {
  heading: RefObject<HTMLDivElement | null>
  overview: RefObject<CameraView | undefined>
  meterEnabled: boolean
  toggleMeter: () => void
  data: OfficeView
  desks: Look[]
  tables: Table[]
  visitor: Uniform
  selected?: Agent
  onSelect: (id: string) => void
  onClose: () => void
  reduced: boolean
  hour: number
  onFail: () => void
}
type Controls = ComponentRef<typeof OrbitControls>
interface CameraProps extends Props {
  labels: RefObject<HTMLDivElement | null>
  controls: RefObject<Controls | null>
  reset: number
}
const yaw = 0.4,
  elevation = 0.59
const direction = new Vector3(
  Math.sin(yaw) * Math.cos(elevation),
  Math.sin(elevation),
  Math.cos(yaw) * Math.cos(elevation),
)
const BaseShadow = memo(({ end, width }: { end: number; width: number }) => (
  <ContactShadows
    position={[0, -0.61, (end + back) / 2]}
    scale={[width + 6, end - back + 6]}
    blur={2.6}
    opacity={0.5}
    color="#734420"
    far={1.22}
    frames={1}
    resolution={512}
  />
))

function Room(props: CameraProps) {
  const {
    data: { agents, totals },
    selected,
    overview,
    controls,
    labels,
    onSelect,
    reduced,
    hour,
    reset,
  } = props
  const { camera, size, gl, scene, invalidate } = useThree()
  useLayoutEffect(() => {
    const studioLights = new RoomEnvironment()
    const generator = new PMREMGenerator(gl)
    const reflections = generator.fromScene(studioLights, 0.03, 0.1, 100, { size: 64 })
    scene.environment = reflections.texture
    scene.environmentIntensity = 0.16
    studioLights.dispose()
    generator.dispose()
    return () => {
      scene.environment = null
      scene.environmentIntensity = 1
      reflections.dispose()
    }
  }, [gl, scene])
  const previous = useRef({ idle: new Map<string, number>(), meeting: new Map<string, number>() })
  const n = agents.length
  // Silence is not a return-to-work signal. Reserve a stopped figure's last place.
  function occupants(zone: 'idle' | 'meeting') {
    return agents
      .filter(
        ({ id, state }) =>
          state.kind === zone || (stationary.has(state.kind) && previous.current[zone].has(id)),
      )
      .map((a) => a.id)
  }
  const attending = occupants('meeting')
  const meetingCount = attending.length
  const room = useMemo(() => layout(n, meetingCount, props.tables), [n, meetingCount, props.tables])
  const spots = {
    idle: reserve(occupants('idle'), previous.current.idle, room.loungeCount * 12),
    meeting: reserve(attending, previous.current.meeting, room.meetingCount * 6),
  }
  useLayoutEffect(() => {
    previous.current = spots
  })
  const end = room.end,
    night = hour < 7 || hour >= 19
  const floor = useMemo(() => studio(props.desks, room), [props.desks, room])
  const guestLooks = useMemo(
    () =>
      new Map(
        agents.flatMap((a) => a.visitors.map((v) => [v.id, look(v.id, props.visitor)] as const)),
      ),
    [props.visitor, JSON.stringify(agents.flatMap((a) => a.visitors.map((v) => v.id)))],
  )
  const width = Math.max(room.width, room.wingWidth)
  const wall = useMemo(() => rear(room.width), [room.width])
  const bulbs = useMemo(() => lamps(room, night), [room, night])
  const side = useMemo(() => windows(room.workEnd, room.width), [room.workEnd, room.width])
  const rearGroup = useRef<Group>(null),
    sideGroup = useRef<Group>(null)
  const focus = agents.findIndex((a) => a.id === selected?.id)
  const target = useRef(new Vector3())
  const destination = useRef(new Vector3())
  const targetZoom = useRef(1)
  const manual = useRef(false)
  const fly = useRef(false)
  const project = useRef(true)
  useLayoutEffect(() => {
    project.current = true
  })
  const v = useMemo(() => new Vector3(), [])
  const depth = end - back
  // Keep the entire canvas interactive, but frame the floor beside the desktop rail.
  const [inset, setInset] = useState({ left: 0, top: 0 })
  useLayoutEffect(() => {
    const heading = props.heading.current
    if (!heading) return
    const wide = heading.offsetWidth > 1
    setInset({
      left: wide ? size.width - heading.offsetWidth : 0,
      top: wide ? heading.offsetTop + heading.offsetHeight : 0,
    })
  }, [props.heading, size.width, size.height])
  const fit = Math.min(
    (size.width - inset.left - 28) / (Math.cos(yaw) * width + Math.sin(yaw) * depth + 1),
    (size.height - inset.top - 96) /
      ((depth * Math.cos(yaw) + width * Math.sin(yaw)) * Math.sin(elevation) + 4.55),
  )
  const zoom = Math.max(1, fit)
  const factor = focus < 0 ? 1 : Math.min(3.2, Math.max(1.4, (size.width - 340) / (zoom * 5.3)))
  useEffect(() => {
    const c = controls.current
    if (!c || !(camera instanceof OrthographicCamera)) return
    if (inset.left)
      camera.setViewOffset(
        size.width,
        size.height,
        -inset.left / 2,
        -inset.top / 2,
        size.width,
        size.height,
      )
    else camera.clearViewOffset()
    manual.current = false
    const saved = focus < 0 ? overview.current : undefined
    if (saved) {
      target.current.fromArray(saved.target)
      destination.current.fromArray(saved.position)
      targetZoom.current = zoom * saved.scale
    } else {
      destination.current.copy(direction)
      if (focus < 0) target.current.set(0, 1.35, (end + back) / 2)
      else {
        const { x, z, yaw: facing } = room.stations[focus]
        const offset = size.width > 600 ? 176 / (zoom * factor) : 0
        target.current.set(
          x + offset * Math.cos(yaw + facing),
          1.1,
          z - offset * Math.sin(yaw + facing),
        )
        destination.current.applyAxisAngle(new Vector3(0, 1, 0), facing)
      }
      destination.current.multiplyScalar(Math.max(40, depth, width)).add(target.current)
      targetZoom.current = zoom * factor
    }
    const jump = reduced || camera.zoom === 1
    if (jump) {
      c.target.copy(target.current)
      camera.position.copy(destination.current)
      camera.zoom = targetZoom.current
      camera.updateProjectionMatrix()
      c.update()
    }
    fly.current = !jump
    project.current = true
    invalidate()
  }, [
    focus,
    reset,
    camera,
    controls,
    overview,
    room,
    depth,
    width,
    zoom,
    factor,
    inset,
    end,
    reduced,
    size.width,
    size.height,
    invalidate,
    n,
  ])
  useEffect(() => {
    gl.shadowMap.autoUpdate = false
    gl.shadowMap.needsUpdate = true
    invalidate()
  }, [gl, room, night, invalidate, floor])
  useFrame((_, delta) => {
    const orbit = controls.current
    if (!orbit || !(camera instanceof OrthographicCamera)) return
    if (fly.current) {
      const f = 1 - Math.exp(-9 * delta)
      orbit.target.lerp(target.current, f)
      camera.position.lerp(destination.current, f)
      camera.zoom = MathUtils.lerp(camera.zoom, targetZoom.current, f)
      if (
        camera.position.distanceTo(destination.current) < 0.01 &&
        Math.abs(camera.zoom - targetZoom.current) < 0.05
      ) {
        orbit.target.copy(target.current)
        camera.position.copy(destination.current)
        camera.zoom = targetZoom.current
        fly.current = false
      }
      camera.updateProjectionMatrix()
      orbit.update()
    }
    rearGroup.current!.visible = camera.position.z > back
    sideGroup.current!.visible = camera.position.x > -room.width / 2
    if (!labels.current || !project.current) return
    project.current = false
    camera.updateMatrixWorld()
    const placed: { x: number; y: number; table?: boolean }[] = []
    for (const node of labels.current.querySelectorAll<HTMLElement>('.table-banner')) {
      const center = room.tables[Number(node.dataset.table)]
      if (!center) continue
      v.set(center.x, 1.95, center.z).project(camera)
      const x = Math.round((size.width * (1 + v.x)) / 2)
      const y = Math.round((size.height * (1 - v.y)) / 2)
      node.style.transform = `translate(${x}px,${y}px) translate(-50%,-50%)`
      node.classList.toggle('compact', camera.zoom < 27)
      node.classList.toggle('icon-only', camera.zoom < 14)
      if (!node.hidden) placed.push({ x, y, table: true })
    }
    const tags = Array.from(labels.current.querySelectorAll('button'))
    const priority = (node: HTMLButtonElement) =>
      Number(['waiting', 'error'].includes(agents[Number(node.dataset.index)]?.state.kind))
    if (n > 12) tags.sort((a, b) => priority(b) - priority(a))
    for (const node of tags) {
      const i = Number(node.dataset.index)
      const pos = room.stations[i]
      if (!pos) continue
      const { id, state } = agents[i]
      const away = focus < 0 && (state.kind === 'idle' || state.kind === 'meeting')
      if (away) {
        const place =
          state.kind === 'idle'
            ? loungePlace(room, spots.idle.get(id)!)
            : meetingPlace(room, spots.meeting.get(id)!)
        const point = place.path.at(-1)!
        v.set(point.x, 3.5, point.z)
      } else if (pos.round)
        v.set(pos.x - 0.92 * Math.sin(pos.yaw), 0.32, pos.z - 0.92 * Math.cos(pos.yaw))
      else v.set(pos.x + (pos.x < 0 ? -0.85 : 1.25), 3.82, pos.z - 0.7)
      v.project(camera)
      const x = Math.round((size.width * (v.x + 1)) / 2)
      let y = Math.round((size.height * (1 - v.y)) / 2)
      const compact = camera.zoom < 55 || pos.round
      const gap = compact ? (n > 12 ? 104 : 78) : 147
      const overlaps = (p: (typeof placed)[number]) =>
        Math.abs(p.x - x) < (p.table ? (camera.zoom < 14 ? 68 : 112) : gap) &&
        Math.abs(p.y - y) < (p.table ? 39 : 30)
      const banner = placed.find((p) => p.table && overlaps(p))
      if (pos.round && !away && banner) y = banner.y + (y < banner.y ? -42 : 42)
      if (priority(node) && !pos.round && placed.some(overlaps)) {
        y -= 34
        if (placed.some(overlaps)) y += 68
      }
      const hidden =
        (focus >= 0 && i !== focus) || placed.some((p) => (!p.table || pos.round) && overlaps(p))
      node.hidden = hidden
      if (hidden) continue
      placed.push({ x, y })
      node.style.transform = `translate(${x}px,${y}px) translate(-50%,-50%)`
      node.classList.toggle('compact', compact)
    }
  })
  return (
    <>
      <OrbitControls
        ref={controls}
        enablePan={false}
        enableZoom={false}
        enableDamping={!reduced}
        dampingFactor={0.16}
        minPolarAngle={0.62}
        maxPolarAngle={1.26}
        onChange={() => {
          project.current = true
          if (manual.current && focus < 0 && controls.current) {
            overview.current = {
              position: camera.position.toArray(),
              target: controls.current.target.toArray(),
              scale: camera.zoom / zoom,
            }
          }
        }}
        onStart={() => {
          manual.current = focus < 0
          fly.current = false
        }}
      />
      <hemisphereLight args={[night ? '#c1cfff' : '#fff5ed', '#ffcaba', night ? 1.13 : 1.46]} />
      <directionalLight
        position={[-6, 16, 4]}
        intensity={night ? 1.68 : 2.31}
        color={night ? '#ffce9d' : '#ffedce'}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-15}
        shadow-camera-right={15}
        shadow-camera-top={16}
        shadow-camera-bottom={-16}
        shadow-normalBias={0.027}
        shadow-bias={-0.00015}
        shadow-radius={3}
      />
      <directionalLight
        position={[6, 6, -5]}
        intensity={0.83}
        color={night ? '#b6c8ff' : '#fff2de'}
      />
      {night && (
        <pointLight
          position={[loungeOffset(room, 0) + 9.18, 2.41, zoneStart(room, 0) + 4.4]}
          color="#ffbc6b"
          intensity={7}
          distance={6}
        />
      )}
      {night && (
        <pointLight
          position={[-4.63, 3.08, back + 1.14]}
          color="#ffba6b"
          intensity={6}
          distance={5.5}
        />
      )}
      <BaseShadow key={`${width}:${end}`} end={end} width={width} />
      <Floor room={room} night={night} />
      <Model kit={floor} />
      <Model kit={bulbs} finish="lit" />
      <group ref={rearGroup}>
        <Model kit={wall} />
        <City end={room.workEnd} width={room.width} night={night} />
        <Prints />
        <Board totals={totals} />
      </group>
      <group ref={sideGroup}>
        <Model kit={side} />
        <City end={room.workEnd} width={room.width} night={night} side />
      </group>
      {agents.map((agent, i) => {
        const { state, id } = agent
        const target =
          state.kind === 'handoff' ? agents.findIndex((a) => a.id === state.target) : -1
        const home = deskPlace(room, i)
        const place =
          state.kind === 'idle'
            ? loungePlace(room, spots.idle.get(id)!)
            : state.kind === 'meeting'
              ? meetingPlace(room, spots.meeting.get(id)!)
              : target >= 0
                ? deskPlace(room, target, true)
                : home
        const figureProps = {
          index: i,
          reduced,
          home,
          onClick: () => onSelect(id),
        }
        return (
          <Fragment
            key={`${id}:${i}:${room.stations[i].x}:${room.stations[i].z}:${room.aisle}:${room.divider}`}
          >
            <Monitor agent={agent} station={room.stations[i]} onClick={figureProps.onClick} />
            {state.kind !== 'offline' && (
              <Figure appearance={props.desks[i]} state={state} place={place} {...figureProps} />
            )}
            {agent.visitors.map((visitor) => (
              <Figure
                key={visitor.id}
                appearance={guestLooks.get(visitor.id)!}
                state={{ kind: 'working' }}
                place={deskPlace(room, i, true)}
                visitor
                {...figureProps}
              />
            ))}
          </Fragment>
        )
      })}
    </>
  )
}

export default function Office(props: Props) {
  const { t, describe } = useLanguage()
  const { data, selected, onSelect, onClose, reduced, onFail } = props
  const [hidden, setHidden] = useState(document.hidden)
  const [show, setShow] = useState(true)
  const [reset, setReset] = useState(0)
  const labels = useRef<HTMLDivElement>(null),
    controls = useRef<Controls>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const stage = useRef<HTMLElement>(null)
  const pinching = useRef(false)
  useEffect(() => {
    const element = stage.current!
    let startDistance = 0,
      startZoom = 0
    let gestureScale = 1
    let damping = false
    const midpoint = new Vector3()
    const anchor = new Vector3()
    function point(x: number, y: number) {
      const rect = element.getBoundingClientRect()
      midpoint.set(
        (2 * (x - rect.left)) / rect.width - 1,
        1 - (2 * (y - rect.top)) / rect.height,
        0,
      )
    }
    function zoomAt(c: Controls, camera: OrthographicCamera, zoom: number) {
      if (!(zoom > 0 && Number.isFinite(zoom))) return
      camera.zoom = zoom
      camera.updateProjectionMatrix()
      midpoint.unproject(camera).sub(anchor)
      camera.position.sub(midpoint)
      c.target.sub(midpoint)
      camera.updateMatrixWorld()
      c.update()
      c.dispatchEvent({ type: 'change', target: c })
    }
    function scaleAt(factor: number, x: number, y: number) {
      const c = controls.current
      if (!c || !(c.object instanceof OrthographicCamera) || startDistance) return
      c.dispatchEvent({ type: 'start', target: c })
      point(x, y)
      anchor.copy(midpoint).unproject(c.object)
      zoomAt(c, c.object, c.object.zoom * factor)
    }
    function wheel(event: WheelEvent) {
      if (event.target instanceof Element && event.target.closest('.camera')) return
      event.preventDefault()
      // Chromium and Firefox deliver trackpad pinches as Ctrl+wheel, including over name tags.
      const factor = event.ctrlKey ? Math.exp(-event.deltaY / 100) : 0.95 ** Math.sign(event.deltaY)
      scaleAt(factor, event.clientX, event.clientY)
    }
    function gesture(event: Event) {
      // Safari trackpads use GestureEvent; on touchscreens the finger positions take precedence.
      if (event.target instanceof Element && event.target.closest('.camera')) return
      if (event.type === 'gesturestart') {
        gestureScale = 1
        return
      }
      if (!('scale' in event) || typeof event.scale !== 'number' || event.scale <= 0) return
      const rect = element.getBoundingClientRect()
      const x =
        'clientX' in event && typeof event.clientX === 'number'
          ? event.clientX
          : rect.left + rect.width / 2
      const y =
        'clientY' in event && typeof event.clientY === 'number'
          ? event.clientY
          : rect.top + rect.height / 2
      scaleAt(event.scale / gestureScale, x, y)
      gestureScale = event.scale
    }
    function pinch(event: TouchEvent) {
      const c = controls.current
      if (!c || !(c.object instanceof OrthographicCamera)) return
      const fingers = Array.from(event.touches).filter(
        (touch) => touch.target instanceof Node && element.contains(touch.target),
      )
      if (!fingers.length) {
        if (startDistance) {
          c.enabled = true
          c.enableDamping = damping
          startDistance = 0
        }
        return
      }
      if (fingers.length === 1) {
        if (event.type === 'touchstart') pinching.current = false
        return
      }
      if (event.cancelable) event.preventDefault()
      const [a, b] = fingers
      const distance = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY)
      if (distance < 1) return
      const camera = c.object
      point((a.clientX + b.clientX) / 2, (a.clientY + b.clientY) / 2)
      if (!startDistance) {
        // Capture both fingers at stage level: a second finger can land on a DOM name tag.
        pinching.current = true
        c.enabled = false
        damping = c.enableDamping
        c.enableDamping = false
        c.dispatchEvent({ type: 'start', target: c })
        c.update()
        startDistance = distance
        startZoom = camera.zoom
        anchor.copy(midpoint).unproject(camera)
        return
      }
      zoomAt(c, camera, (startZoom * distance) / startDistance)
    }
    element.addEventListener('wheel', wheel, { passive: false })
    element.addEventListener('gesturestart', gesture)
    element.addEventListener('gesturechange', gesture)
    const events = ['touchstart', 'touchmove', 'touchend', 'touchcancel'] as const
    for (const name of events)
      element.addEventListener(name, pinch, { capture: true, passive: false })
    return () => {
      element.removeEventListener('wheel', wheel)
      element.removeEventListener('gesturestart', gesture)
      element.removeEventListener('gesturechange', gesture)
      for (const name of events) element.removeEventListener(name, pinch, true)
    }
  }, [])
  const [supported] = useState(() => {
    const probe = document.createElement('canvas').getContext('webgl2')
    probe?.getExtension('WEBGL_lose_context')?.loseContext()
    return !!probe
  })
  useLayoutEffect(() => {
    const element = canvas.current
    if (!element) return
    element.addEventListener('webglcontextlost', onFail)
    // Fiber deliberately releases the context when this view unmounts.
    return () => element.removeEventListener('webglcontextlost', onFail)
  }, [onFail])
  useEffect(() => {
    if (!supported) onFail()
    const change = () => setHidden(document.hidden)
    document.addEventListener('visibilitychange', change)
    return () => document.removeEventListener('visibilitychange', change)
  }, [supported, onFail])
  function adjust(angle: number, amount = 1, tilt = 0) {
    const c = controls.current
    if (!c || !(c.object instanceof OrthographicCamera)) return
    const cam = c.object
    c.dispatchEvent({ type: 'start', target: c })
    const right = new Vector3(1, 0, 0).applyQuaternion(cam.quaternion)
    cam.position
      .sub(c.target)
      .applyAxisAngle(right, tilt)
      .applyAxisAngle(new Vector3(0, 1, 0), angle)
      .add(c.target)
    const zoom = cam.zoom * amount
    if (zoom > 0 && Number.isFinite(zoom)) cam.zoom = zoom
    cam.updateProjectionMatrix()
    c.update()
    c.dispatchEvent({ type: 'change', target: c })
  }
  return (
    <section
      ref={stage}
      onPointerDownCapture={(event) => {
        if (event.pointerType !== 'touch') pinching.current = false
      }}
      onClickCapture={(event) => {
        if (pinching.current && event.detail) {
          event.stopPropagation()
          pinching.current = false
        }
      }}
      className="stage"
      aria-label={t.office}
      onKeyDown={(event) => {
        switch (event.key) {
          case 'ArrowLeft':
            adjust(-Math.PI / 12)
            break
          case 'ArrowRight':
            adjust(Math.PI / 12)
            break
          case 'ArrowUp':
            adjust(0, 1, -0.1)
            break
          case 'ArrowDown':
            adjust(0, 1, 0.1)
            break
          case '+':
          case '=':
            adjust(0, 1.22)
            break
          case '-':
            adjust(0, 0.82)
            break
          default:
            return
        }
        event.preventDefault()
      }}
    >
      {supported && (
        <Canvas
          ref={canvas}
          orthographic
          camera={{ position: [12, 22, 31], near: 0.1, far: 2000 }}
          gl={{ antialias: true, alpha: true }}
          dpr={[1, 1.5]}
          shadows={{ type: PCFShadowMap }}
          frameloop={hidden ? 'never' : reduced ? 'demand' : 'always'}
        >
          <Room {...props} controls={controls} labels={labels} reset={reset} />
        </Canvas>
      )}
      <div className="tags" ref={labels}>
        {props.tables.map((table, index) => {
          const manager = data.agents.find((a) => a.id === table.manager)
          return (
            <div
              className="table-banner"
              key={table.id}
              data-table={index}
              hidden={!show || !!selected}
            >
              {table.logo ? (
                <img src={table.logo} alt="" />
              ) : (
                <b>{table.name.slice(0, 2).toUpperCase()}</b>
              )}
              <span>
                <strong>{table.name}</strong>
                {manager && (
                  <small>
                    {t.pjm} · {manager.name}
                  </small>
                )}
              </span>
            </div>
          )
        })}
        {data.agents.map(({ id, name, role, state }, i) => {
          const urgent = state.kind === 'waiting' || state.kind === 'error'
          return (
            <button
              key={id}
              className="tag"
              data-index={i}
              style={{ visibility: show || urgent ? 'visible' : 'hidden' }}
              aria-label={`${t.focus} ${name}, ${role ?? t.role}, ${describe(state)}`}
              title={`${name} · ${role ?? t.role} · ${describe(state)}`}
              onClick={() => onSelect(id)}
            >
              <Status state={state} />
              <strong>{name}</strong>
              <small>{role}</small>
            </button>
          )
        })}
      </div>
      <div role="group" aria-label={t.controls} className="camera card">
        <button
          className="icon"
          title={t.left}
          aria-label={t.left}
          onClick={() => adjust(-Math.PI / 6)}
        >
          <RotateCcw />
        </button>
        <button
          className="icon"
          title={t.right}
          aria-label={t.right}
          onClick={() => adjust(Math.PI / 6)}
        >
          <RotateCw />
        </button>
        <span className="divider" />
        <button className="icon" title={t.out} aria-label={t.out} onClick={() => adjust(0, 0.82)}>
          <Minus />
        </button>
        <button
          className="icon"
          title={t.reset}
          aria-label={t.reset}
          onClick={() => {
            props.overview.current = undefined
            if (selected) onClose()
            setReset((r) => r + 1)
          }}
        >
          <Maximize />
        </button>
        <button className="icon" title={t.in} aria-label={t.in} onClick={() => adjust(0, 1.22)}>
          <Plus />
        </button>
        <span className="divider" />
        <button
          className="icon"
          title={t.labels}
          aria-label={t.labels}
          aria-pressed={show}
          onClick={() => setShow(!show)}
        >
          <Tags />
        </button>
        <button
          className="icon"
          title={t.consumption.meter}
          aria-label={t.consumption.meter}
          aria-pressed={props.meterEnabled}
          onClick={props.toggleMeter}
        >
          <Gauge />
        </button>
      </div>
    </section>
  )
}
