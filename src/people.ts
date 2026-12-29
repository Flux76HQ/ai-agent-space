// The SVG portrait and the animated rig share the same factory finishes.
const finishes = [
  ['#e55943', '#ffcf85', '#ffedda', 'twin'],
  ['#24847e', '#92ffee', '#edfff9', 'audio'],
  ['#9771ca', '#e0cbff', '#faf1ff', 'leaf'],
  ['#617493', '#bbecff', '#ebf0fc', 'fin'],
  ['#cc6440', '#ffe1a2', '#fff4e7', 'aerial'],
  ['#3578bf', '#91ebff', '#edf7ff', 'peak'],
  ['#869f48', '#e2ff9b', '#fcffeb', 'crest'],
  ['#ab587d', '#ffbada', '#ffedf2', 'twin'],
  ['#598891', '#abf5ed', '#eefeff', 'audio'],
  ['#406eb4', '#95eaff', '#eff5ff', 'aerial'],
  ['#e38824', '#ffe57b', '#fff4d7', 'fin'],
  ['#577d66', '#b0ffcd', '#f4ffef', 'audio'],
] as const

export function look(id: string) {
  let seed = 2166136261
  for (const char of id) seed = Math.imul(seed ^ char.charCodeAt(0), 16777619) >>> 0
  const style = seed % finishes.length
  const [paint, light, shell, crown] = finishes[style]
  return {
    paint,
    light,
    shell,
    crown,
    eyes: (seed >>> 10) % 4,
    badge: (seed >>> 16) % 3,
    width: 0.96 + ((seed >>> 12) % 5) * 0.02,
    height: 0.94 + ((seed >>> 20) % 5) * 0.03,
    side: seed & 1 ? 1 : -1,
  }
}

export type Look = ReturnType<typeof look>
export const graphite = '#263341'
export const alloy = '#85959e'
