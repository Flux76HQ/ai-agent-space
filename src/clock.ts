import { zone } from './events'

const clock = new Intl.DateTimeFormat('en-GB', {
  timeZone: zone,
  hour: '2-digit',
  hourCycle: 'h23',
})
export const hour = (now: number) => Number(clock.format(now))

export function duration(seconds?: number) {
  if (seconds === undefined) return '—'
  const minutes = Math.floor(seconds / 60)
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`
}
