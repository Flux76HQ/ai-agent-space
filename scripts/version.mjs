import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'

const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim()
const [mode, base = 'HEAD'] = process.argv.slice(2)
const files = git(
  'diff',
  '--no-renames',
  '--name-only',
  ...(mode === 'staged' ? ['--cached'] : []),
  base,
)
if (!files.split('\n').some((path) => path && !/\.(md|txt)$/i.test(path) && path !== 'VERSION'))
  process.exit(0)
const prev = git('ls-tree', '--name-only', base, 'VERSION') ? git('show', `${base}:VERSION`) : '0.0.0'
const current = mode === 'staged' ? git('show', ':VERSION') : readFileSync('VERSION', 'utf8').trim()
const version = (value) => {
  if (!/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(value))
    throw Error('Set VERSION to MAJOR.MINOR.PATCH')
  return value.split('.').map(Number)
}
const from = version(prev)
const diff =
  version(current)
    .map((n, i) => n - from[i])
    .find((n) => n !== 0) ?? 0
if (diff > 0) process.exit(0)
if (mode !== 'bump')
  throw Error(`Protected files changed. Run npm run bump and git add VERSION (base ${prev}).`)
from[2]++
writeFileSync('VERSION', `${from.join('.')}\n`)
