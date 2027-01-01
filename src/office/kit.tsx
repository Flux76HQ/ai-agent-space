import { useLayoutEffect, useRef } from 'react'
import {
  BoxGeometry,
  BufferGeometry,
  Color,
  CylinderGeometry,
  Euler,
  ExtrudeGeometry,
  Float32BufferAttribute,
  InstancedMesh,
  Matrix4,
  MeshStandardMaterial,
  Quaternion,
  SphereGeometry,
  Shape as Outline,
  TorusGeometry,
  Vector3,
} from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'

// Stacked superellipses give the shells a continuous cheek, chin and shoulder profile.
function mould(rings: [number, number, number, number?][], power: number) {
  const positions: number[] = [],
    faces: number[] = []
  const steps = 32
  const curve = (n: number) => Math.sign(n) * Math.abs(n) ** power
  rings.forEach(([y, w, d, offset = 0], j) => {
    for (let i = 0; i < steps; i++) {
      const a = (2 * Math.PI * i) / steps
      positions.push(w * curve(Math.sin(a)), y, offset + d * curve(Math.cos(a)))
      if (j === 0) continue
      const l = (j - 1) * steps + i,
        r = (j - 1) * steps + ((i + 1) % steps)
      faces.push(l, r, l + steps, r, r + steps, l + steps)
    }
  })
  const g = new BufferGeometry()
  g.setAttribute('position', new Float32BufferAttribute(positions, 3))
  g.setIndex(faces)
  g.computeVertexNormals()
  return g
}

function panel(points: [number, number][]) {
  const outline = new Outline()
  points.forEach(([x, y], i) => (i ? outline.lineTo(x, y) : outline.moveTo(x, y)))
  outline.closePath()
  return mergeVertices(new ExtrudeGeometry(outline, { depth: 1, bevelEnabled: false }))
}
const geometry = {
  triangle: panel([
    [-0.5, 0.5],
    [0.5, 0.5],
    [0, -0.5],
  ]),
  shield: panel([
    [-0.5, 0.34],
    [0, 0.5],
    [0.5, 0.34],
    [0.4, -0.19],
    [0, -0.5],
    [-0.4, -0.19],
  ]),
  box: new BoxGeometry(),
  soft: mergeVertices(new RoundedBoxGeometry(1, 1, 1, 1, 0.13)),
  pod: mergeVertices(new RoundedBoxGeometry(1, 1, 1, 2, 0.34)),
  helmet: mould(
    [
      [-0.56, 0, 0],
      [-0.552, 0.23, 0.202],
      [-0.51, 0.391, 0.345],
      [-0.46, 0.48, 0.411],
      [-0.36, 0.558, 0.47],
      [-0.25, 0.606, 0.504],
      [-0.12, 0.635, 0.527],
      [0.058, 0.64, 0.53],
      [0.105, 0.634, 0.525],
      [0.128, 0.596, 0.494],
      [0.129, 0, 0],
    ],
    0.71,
  ),
  bezel: mould(
    [
      [0.148, 0, 0],
      [0.149, 0.596, 0.492],
      [0.16, 0.639, 0.527],
      [0.21, 0.634, 0.52],
      [0.292, 0.619, 0.505],
      [0.37, 0.596, 0.474],
      [0.431, 0.562, 0.434],
      [0.481, 0.508, 0.38],
      [0.49, 0.44, 0.332],
      [0.491, 0, 0],
    ],
    0.71,
  ),
  gasket: mould(
    [
      [0.09, 0, 0],
      [0.093, 0.627, 0.514],
      [0.176, 0.627, 0.514],
      [0.177, 0, 0],
    ],
    0.71,
  ),
  torso: mould(
    [
      [-0.38, 0, 0],
      [-0.37, 0.238, 0.214],
      [-0.31, 0.295, 0.259],
      [-0.18, 0.333, 0.301],
      [0.045, 0.41, 0.36],
      [0.16, 0.428, 0.355],
      [0.25, 0.396, 0.324],
      [0.31, 0.32, 0.251],
      [0.34, 0.205, 0.194],
      [0.34, 0, 0],
    ],
    0.84,
  ),
  boot: mould(
    [
      [-0.145, 0, 0],
      [-0.145, 0.187, 0.272, 0.052],
      [-0.105, 0.213, 0.3, 0.053],
      [0, 0.208, 0.28, 0.043],
      [0.079, 0.18, 0.22, 0.016],
      [0.14, 0.13, 0.13, -0.034],
      [0.15, 0, 0],
    ],
    0.74,
  ),
  leaf: new SphereGeometry(0.5, 8, 5),
  ball: new SphereGeometry(0.5, 12, 8),
  rod: new CylinderGeometry(0.5, 0.5, 1, 16),
  round: new CylinderGeometry(0.5, 0.5, 1, 64),
  pot: new CylinderGeometry(0.5, 0.37, 1, 16),
  ring: new TorusGeometry(0.44, 0.06, 6, 20),
}
type Shape = keyof typeof geometry
type Part = { matrix: Matrix4; color: Color }
export class Kit {
  parts = new Map<Shape, Part[]>()
  origin = new Vector3()
  place(kit: Kit, x: number, z: number, yaw: number) {
    const transform = new Matrix4().makeRotationY(yaw).setPosition(x, 0, z)
    for (const [shape, parts] of kit.parts) {
      const batch = this.parts.get(shape) ?? []
      for (const part of parts)
        batch.push({ matrix: transform.clone().multiply(part.matrix), color: part.color })
      this.parts.set(shape, batch)
    }
  }
  add(
    shape: Shape,
    paint: string,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    rx = 0,
    ry = 0,
    rz = 0,
  ) {
    const matrix = new Matrix4().compose(
      new Vector3(x, y, z).add(this.origin),
      new Quaternion().setFromEuler(new Euler(rx, ry, rz)),
      new Vector3(w, h, d),
    )
    const batch = this.parts.get(shape) ?? []
    batch.push({ matrix, color: new Color(paint) })
    this.parts.set(shape, batch)
  }
}

// A rigid robot part moves as one object. Bake its colours and local transforms
// once so fingers, trim and joints do not each require separate draw calls.
export function bake(kit: Kit) {
  const pieces: BufferGeometry[] = []
  for (const [key, instances] of kit.parts)
    for (const part of instances) {
      const piece = geometry[key].clone().deleteAttribute('uv').applyMatrix4(part.matrix)
      const colors = new Float32Array(piece.getAttribute('position').count * 3)
      for (let i = 0; i < colors.length; i += 3) part.color.toArray(colors, i)
      piece.setAttribute('color', new Float32BufferAttribute(colors, 3))
      pieces.push(piece)
    }
  return mergeGeometries(pieces)
}

const enamel = new MeshStandardMaterial({ vertexColors: true, roughness: 0.28, metalness: 0.18 })
const fabric = new MeshStandardMaterial({ vertexColors: true, roughness: 0.93 })

export function Enamel({ shape, cloth = false }: { shape: BufferGeometry; cloth?: boolean }) {
  return <mesh geometry={shape} material={cloth ? fabric : enamel} castShadow receiveShadow />
}

type Finish = 'matte' | 'lit'

function Batch({ shape, parts, finish }: { shape: Shape; parts: Part[]; finish: Finish }) {
  const ref = useRef<InstancedMesh>(null)
  useLayoutEffect(() => {
    const mesh = ref.current!
    parts.forEach(({ matrix, color }, i) => {
      mesh.setMatrixAt(i, matrix)
      mesh.setColorAt(i, color)
    })
    mesh.instanceMatrix.needsUpdate = true
    mesh.instanceColor!.needsUpdate = true
    mesh.computeBoundingSphere()
  }, [parts])
  return (
    <instancedMesh
      ref={ref}
      args={[geometry[shape], undefined, parts.length]}
      castShadow={finish !== 'lit'}
      receiveShadow
    >
      {finish === 'lit' ? <meshBasicMaterial /> : <meshLambertMaterial />}
    </instancedMesh>
  )
}
export function Model({ kit, finish = 'matte' }: { kit: Kit; finish?: Finish }) {
  return Array.from(kit.parts, ([shape, parts]) => (
    <Batch key={shape} shape={shape} parts={parts} finish={finish} />
  ))
}
