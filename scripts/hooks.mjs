import { execFileSync } from 'node:child_process'
import { existsSync } from 'node:fs'

if (!process.env.CI && existsSync('.git')) {
  const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim()
  const hooks = git('config', '--get-regexp', '^(core\\.hooksPath|core\\.bare)$')
  if (!/^core\.hookspath /im.test(hooks)) {
    git('config', '--local', 'extensions.worktreeConfig', 'true')
    git('config', '--worktree', 'core.hooksPath', '.githooks')
  }
}
