import { zone } from './events'

const clock = new Intl.DateTimeFormat('nl-NL', {
  timeZone: zone,
  hour: '2-digit',
  minute: '2-digit',
})
export const stamp = new Intl.DateTimeFormat('nl-NL', {
  timeZone: zone,
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
})
export const time = (at: number | string) => clock.format(new Date(at))
export const hour = (now: number) => Number(time(now).split(':')[0])

export function duration(seconds?: number) {
  if (seconds === undefined) return '—'
  const minutes = Math.floor(seconds / 60)
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`
}
