import { DatabaseSync } from 'node:sqlite'
import { config } from './config.ts'

const cfg = config(process.env)
if (process.argv[2] !== '--reset-owner' || !cfg.SETUP_KEY)
  throw Error('Stop the stack, set a fresh SETUP_KEY and confirm with --reset-owner')
const db = new DatabaseSync('/data/space.sqlite')
try {
  if (!db.prepare('DELETE FROM owner WHERE id=1').run().changes)
    throw Error('No existing owner to reset')
  console.log('Owner credentials removed. Restart and complete setup using the new key.')
} finally {
  db.close()
}
