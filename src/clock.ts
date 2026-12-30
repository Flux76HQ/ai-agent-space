import { zone } from './events'

const clock = new Intl.DateTimeFormat('nl-NL', { timeZone: zone, hour: '2-digit', minute: '2-digit' })
export const time = (at: number | string) => clock.format(new Date(at))
export const hour = (now: number) => Number(time(now).split(':')[0])
