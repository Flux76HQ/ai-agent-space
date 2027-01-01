import type { Place, Point } from './layout'

const same = (a: Point, b: Point) => a.x === b.x && a.z === b.z

// Every seat has a path from the main aisle. Retrace only the unshared
// portion, keeping partial steps when an event changes the destination.
export class Walker {
  position: Point
  yaw: number
  stride = 0
  seated = 0
  lounge: Place['lounge']
  moving = false
  private trail: Point[]

  constructor(place: Place) {
    this.position = { ...place.path.at(-1)! }
    this.yaw = place.yaw
    this.trail = [...place.path]
    this.seated = Number(place.seated)
    this.lounge = place.lounge
  }

  advance(place: Place, dt: number, reduced: boolean) {
    const { path } = place
    const here = this.position
    if (reduced || (same(here, path.at(-1)!) && !same(this.trail[0], path[0]))) {
      Object.assign(here, path.at(-1))
      this.trail = [...path]
      this.yaw = place.yaw
      this.seated = Number(place.seated)
      this.lounge = place.lounge
      this.moving = false
      return
    }
    const trail = this.trail
    const shared = trail.every((p, i) => path[i] && same(p, path[i]))
    const returning = !shared && trail.length > 1
    let next = returning
      ? trail[trail.length - 2]
      : shared
        ? (path[trail.length] ?? path.at(-1)!)
        : path[0]
    // A change of plan halfway down a corridor must not cut across furniture.
    const turnBack = next.x !== here.x && next.z !== here.z
    if (turnBack) next = trail.at(-1)!
    const dx = next.x - here.x,
      dz = next.z - here.z
    const distance = Math.hypot(dx, dz)
    this.moving = distance > 0.0001
    const sitting = !this.moving && place.seated
    if (sitting) this.lounge = place.lounge
    this.seated = Math.max(0, Math.min(1, this.seated + dt * (sitting ? 4 : -5)))
    const heading = this.moving ? Math.atan2(dx, dz) : place.yaw
    const angle = heading - this.yaw
    this.yaw += Math.atan2(Math.sin(angle), Math.cos(angle)) * (1 - Math.exp(-14 * dt))
    if (distance === 0 && shared && trail.length === path.length) return
    const step = Math.min(distance, dt * 3.15 * (1 - this.seated))
    this.stride += step * 5.1
    if (step < distance) {
      here.x += (dx * step) / distance
      here.z += (dz * step) / distance
    } else {
      Object.assign(here, next)
      if (turnBack) {
        if (trail.length === 1 && !shared) trail[0] = { x: here.x, z: path[0].z }
      } else if (returning) trail.pop()
      else if (!shared) trail[0] = next
      else if (trail.length < path.length) trail.push(next)
    }
  }
}
