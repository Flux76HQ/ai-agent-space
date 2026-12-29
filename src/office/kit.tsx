import { useLayoutEffect, useRef } from 'react'
import {
  BoxGeometry,
  Color,
  CylinderGeometry,
  Euler,
  InstancedMesh,
  Matrix4,
  Quaternion,
  SphereGeometry,
  TorusGeometry,
  Vector3,
} from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

const geometry = {
  box: new BoxGeometry(),
  soft: new RoundedBoxGeometry(1, 1, 1, 1, 0.14),
  ball: new SphereGeometry(0.5, 16, 12),
  rod: new CylinderGeometry(0.5, 0.5, 1, 16),
  pot: new CylinderGeometry(0.5, 0.37, 1, 16),
  ring: new TorusGeometry(0.44, 0.06, 6, 20),
}
type Shape = keyof typeof geometry
type Part = { matrix: Matrix4; color: Color }
export class Kit {
  parts = new Map<Shape, Part[]>()
  origin = new Vector3()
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

function Batch({ shape, parts }: { shape: Shape; parts: Part[] }) {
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
    <instancedMesh ref={ref} args={[geometry[shape], undefined, parts.length]} castShadow receiveShadow>
      <meshLambertMaterial />
    </instancedMesh>
  )
}
export function Model({ kit }: { kit: Kit }) {
  return Array.from(kit.parts, ([shape, parts]) => <Batch key={shape} shape={shape} parts={parts} />)
}
