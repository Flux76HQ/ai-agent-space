import { execFileSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { mkdtempSync, rmSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { setTimeout as wait } from 'node:timers/promises'
import assert from 'node:assert/strict'

const secret = () => randomBytes(32).toString('hex')
const image = process.argv[2]
assert.ok(image, 'Pass a locally built image tag')
const directory = mkdtempSync(join(process.cwd(), 'space-container-'))
const env = {
  ...process.env,
  APP_KEY: secret(),
  SETUP_KEY: secret(),
  COLLECTOR_TOKEN: secret(),
  PUBLIC_ORIGIN: 'https://example.org',
  DATA_PATH: process.platform === 'win32' ? '/srv/space-test' : directory,
}
const docker = (...args) =>
  execFileSync('docker', args, { env, encoding: 'utf8', timeout: 60000 }).trim()
const uid = process.getuid?.() ?? 99,
  gid = process.getgid?.() ?? 100
let verified = false
try {
  for (let iteration = 0; iteration < 2; iteration++) {
    const id = docker(
      'run',
      '-d',
      '--read-only',
      '--cap-drop=ALL',
      '--user',
      `${uid}:${gid}`,
      '-p',
      '127.0.0.1::3000',
      '--mount',
      `type=bind,source=${directory},target=/data`,
      '-e',
      'APP_KEY',
      '-e',
      'SETUP_KEY',
      '-e',
      'COLLECTOR_TOKEN',
      '-e',
      'DATA_PATH',
      '-e',
      'PUBLIC_ORIGIN',
      image,
    )
    try {
      const url = 'http://' + docker('port', id, '3000/tcp')
      let healthy = false
      for (let i = 0; i < 40; i++) {
        await wait(500)
        try {
          if ((await fetch(url + '/healthz', { signal: AbortSignal.timeout(2000) })).status === 204) {
            healthy = true
            break
          }
        } catch (e) {
          if (!(e instanceof TypeError)) throw e
        }
      }
      assert.ok(healthy, `Container not ready: ${docker('logs', id).slice(-600)}`)
      assert.equal((await fetch(url + '/api/v1/live')).status, 401)
      const send = (body) =>
        fetch(url + '/api/v1/events', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${env.COLLECTOR_TOKEN}`,
          },
          body: JSON.stringify(body),
        })
      if (!iteration) {
        const result = await send([
          {
            version: 1,
            type: 'heartbeat',
            mode: 'live',
            sourceId: 'office',
            sequence: 1,
            eventId: 'probe',
            observedAt: new Date().toISOString(),
            data: { observing: true },
          },
        ])
        assert.equal(result.status, 204)
      } else {
        const count = docker(
          'exec',
          id,
          'node',
          '-e',
          `const db=new(require('node:sqlite').DatabaseSync)('/data/space.sqlite',{readOnly:true});console.log(db.prepare("SELECT count(*) n FROM latest WHERE event_id='probe'").get().n)`,
        )
        assert.equal(count, '1')
        assert.ok(statSync(join(directory, 'space.sqlite')).size > 0)
        verified = true
      }
    } finally {
      docker('rm', '-f', id)
    }
  }
} finally {
  rmSync(directory, { recursive: true, force: true })
}
assert.ok(verified)
console.log('Verified authenticated ingestion and SQLite persistence across container replacement.')
