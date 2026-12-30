import { createHmac, randomUUID } from 'node:crypto'
import type { DatabaseSync } from 'node:sqlite'
import type { FastifyInstance, FastifyRequest } from 'fastify'
import { z } from 'zod'
import { decrypt, encrypt } from './auth.ts'
import type { Config } from './config.ts'

export const bridgePath = '/api/v1/chat/bridge'
const week = 7 * 86400_000
const message = z.strictObject({ id: z.uuid(), text: z.string().trim().min(1).max(4000) })
const answer = z.strictObject({
  id: z.uuid(),
  status: z.enum(['answered', 'partial']),
  text: z.string().trim().min(1).max(16000),
})
const report = z.union([
  answer,
  z.strictObject({ id: z.uuid(), status: z.enum(['failed', 'unknown', 'withheld']) }),
])
const page = z.strictObject({ before: z.coerce.number().int().positive().optional() })

export function unreadReplies(db: DatabaseSync, cfg: Config) {
  if (!cfg.CHAT_BRIDGE_TOKEN || cfg.OFFICE_MODE !== 'live') return 0
  return Number(
    db.prepare('SELECT count(*) AS n FROM chat WHERE unread=1 AND created>?').get(Date.now() - week)?.n,
  )
}

export function installChat(
  app: FastifyInstance,
  db: DatabaseSync,
  cfg: Config,
  owner: (req: FastifyRequest) => boolean,
  changed: (newReply: boolean) => void,
) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS chat (
      seq INTEGER PRIMARY KEY AUTOINCREMENT, id TEXT NOT NULL UNIQUE,
      thread TEXT NOT NULL, created INTEGER NOT NULL, claimed INTEGER,
      status TEXT NOT NULL, message TEXT NOT NULL, reply TEXT
    );
    CREATE INDEX IF NOT EXISTS chat_time ON chat(created);
    DROP INDEX IF EXISTS chat_busy;
    CREATE UNIQUE INDEX IF NOT EXISTS chat_claim ON chat((1)) WHERE status='claimed';
    DELETE FROM chat WHERE NOT EXISTS (SELECT 1 FROM owner WHERE id=1);
    UPDATE chat SET status='expired' WHERE status='queued';
  `)
  if (!db.prepare("SELECT 1 FROM pragma_table_info('chat') WHERE name='unread'").get())
    db.exec('ALTER TABLE chat ADD COLUMN unread INTEGER NOT NULL DEFAULT 0')
  const occupied = () => !!db.prepare("SELECT 1 FROM chat WHERE status='claimed'").get()
  const expireQueue = () => db.prepare("UPDATE chat SET status='expired' WHERE status='queued'").run()
  const prune = () => {
    const now = Date.now()
    if (db.prepare('DELETE FROM chat WHERE created <= ?').run(now - week).changes) changed(false)
    const timeout = db
      .prepare("UPDATE chat SET status='unknown' WHERE status='claimed' AND claimed <= ?")
      .run(now - 660000)
    // A follow-up may depend on the preceding instruction. Do not execute it out of context.
    if (
      timeout.changes ||
      db.prepare("SELECT 1 FROM chat WHERE status='queued' AND created<=?").get(now - 900000)
    ) {
      expireQueue()
      changed(false)
    }
  }
  prune()
  const timer = setInterval(prune, 60_000)
  timer.unref()
  app.addHook('onClose', async () => {
    clearInterval(timer)
  })
  if (!cfg.CHAT_BRIDGE_TOKEN || cfg.OFFICE_MODE !== 'live') return

  const key = createHmac('sha256', Buffer.from(cfg.APP_KEY, 'hex'))
    .update('space:portal-chat:v1')
    .digest()
  let lastPoll = 0
  let wake: (() => void) | undefined
  app.addHook('preClose', async () => {
    wake?.()
  })
  const online = () => Date.now() - lastPoll < 15000 || occupied()
  app.get('/api/v1/chat', async (req, res) => {
    if (!owner(req)) return res.code(401).send()
    const query = page.safeParse(req.query)
    if (!query.success) return res.code(400).send()
    prune()
    const rows = db
      .prepare('SELECT * FROM chat WHERE seq < ? ORDER BY seq DESC LIMIT 51')
      .all(query.data.before ?? Number.MAX_SAFE_INTEGER)
    return {
      online: online(),
      more: rows.length > 50,
      messages: rows
        .slice(0, 50)
        .reverse()
        .map((row) => ({
          seq: row.seq,
          id: row.id,
          at: row.created,
          status: row.status,
          unread: !!row.unread,
          text: decrypt(String(row.message), key),
          reply: row.reply ? decrypt(String(row.reply), key) : undefined,
        })),
    }
  })
  app.post('/api/v1/chat/read', async (req, res) => {
    if (!owner(req)) return res.code(401).send()
    const ids = z.strictObject({ ids: z.array(z.uuid()).min(1).max(50) }).safeParse(req.body)
    if (!ids.success) return res.code(400).send()
    const mark = db.prepare('UPDATE chat SET unread=0 WHERE id=? AND unread=1')
    let cleared = 0
    for (const id of ids.data.ids) cleared += Number(mark.run(id).changes)
    if (cleared) changed(false)
    return { ok: true }
  })
  app.post(
    '/api/v1/chat',
    { config: { rateLimit: { max: 12, timeWindow: 60000 } } },
    async (req, res) => {
      if (!owner(req)) return res.code(401).send()
      const input = message.safeParse(req.body)
      if (!input.success) return res.code(400).send()
      prune()
      const { id, text } = input.data
      const prior = db.prepare('SELECT message FROM chat WHERE id=?').get(id)
      if (prior) return decrypt(String(prior.message), key) === text ? { id } : res.code(409).send()
      if (!online()) return res.code(503).send()
      if (db.prepare("SELECT 1 FROM chat WHERE status='queued' LIMIT 1 OFFSET 9").get())
        return res.code(429).send()
      const thread =
        db.prepare('SELECT thread FROM chat ORDER BY seq DESC LIMIT 1').get()?.thread ?? randomUUID()
      db.prepare("INSERT INTO chat(id,thread,created,status,message) VALUES(?,?,?,'queued',?)").run(
        id,
        thread,
        Date.now(),
        encrypt(text, key),
      )
      wake?.()
      changed(false)
      return res.code(202).send({ id })
    },
  )
  app.post(bridgePath, async (req, res) => {
    if (z.strictObject({ check: z.literal(true) }).safeParse(req.body).success) return { ok: true }
    const poll = z
      .strictObject({ poll: z.literal(true), wait: z.literal(true).optional() })
      .safeParse(req.body)
    if (poll.success) {
      prune()
      lastPoll = Date.now()
      if (
        poll.data.wait &&
        !wake &&
        !occupied() &&
        !db.prepare("SELECT 1 FROM chat WHERE status='queued'").get()
      ) {
        await new Promise<void>((resolve) => {
          const release = () => {
            clearTimeout(timer)
            res.raw.off('close', release)
            wake = undefined
            resolve()
          }
          const timer = setTimeout(release, 10000)
          wake = release
          res.raw.once('close', release)
        })
        if (res.raw.destroyed) return
        lastPoll = Date.now()
      }
      // Never hand out the same instruction twice, even if delivery is uncertain.
      const row = db
        .prepare(
          `UPDATE chat SET status='claimed', claimed=?
           WHERE seq=(SELECT seq FROM chat WHERE status='queued' ORDER BY seq LIMIT 1)
           AND NOT EXISTS (SELECT 1 FROM chat WHERE status='claimed')
           RETURNING id,thread,message`,
        )
        .get(lastPoll)
      if (row) changed(false)
      return row ? { id: row.id, thread: row.thread, text: decrypt(String(row.message), key) } : {}
    }
    const input = report.safeParse(req.body)
    if (!input.success) return res.code(400).send()
    const result = input.data
    const reply = 'text' in result ? encrypt(result.text, key) : null
    const saved = db
      .prepare("UPDATE chat SET status=?, reply=?, unread=? WHERE id=? AND status='claimed'")
      .run(result.status, reply, Number(!!reply), result.id)
    if (saved.changes) {
      if (result.status === 'unknown' || result.status === 'failed') expireQueue()
      changed(!!reply)
    }
    if (
      !saved.changes &&
      !db.prepare('SELECT 1 FROM chat WHERE id=? AND status=?').get(result.id, result.status)
    )
      return res.code(409).send()
    return { ok: true }
  })
}
