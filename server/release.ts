import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'

export const version = readFileSync('VERSION', 'utf8').trim()
export const commit = /^[a-f0-9]{40}$/.test(process.env.SPACE_COMMIT ?? '')
  ? process.env.SPACE_COMMIT
  : null

// The session check must still identify a changed build after a restart invalidates login.
export const buildId = createHash('sha256')
  .update(`${version}:${commit ?? ''}`)
  .digest('hex')
