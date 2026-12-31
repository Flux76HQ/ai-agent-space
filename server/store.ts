import { DatabaseSync } from 'node:sqlite'
import { eventSchema, sessionStepLimit, storedSessionStep, type SpaceEvent } from '../src/events.ts'

function stream(e: SpaceEvent) {
  if (e.type === 'agent.snapshot') return `agent:${e.agentId}`
  if (e.type === 'task.snapshot') return `task:${e.data.id}`
  return e.type
}

export function openStore(file: string) {
  const db = new DatabaseSync(file)
  db.exec(`
    PRAGMA busy_timeout=3000;
    CREATE TABLE IF NOT EXISTS latest (
      source TEXT, stream TEXT, seq INTEGER, event_id TEXT, body TEXT,
      PRIMARY KEY(source,stream), UNIQUE(source,event_id)
    );
    CREATE TABLE IF NOT EXISTS history (
      source TEXT, seq INTEGER, event_id TEXT, body TEXT,
      PRIMARY KEY(source,seq), UNIQUE(source,event_id)
    );
    CREATE TABLE IF NOT EXISTS session_steps (
      source TEXT NOT NULL, agent TEXT NOT NULL, session TEXT NOT NULL,
      seq INTEGER NOT NULL, body TEXT NOT NULL, PRIMARY KEY(source,seq)
    );
    CREATE INDEX IF NOT EXISTS session_lookup ON session_steps(source,agent,session,seq);
    CREATE TABLE IF NOT EXISTS owner (id INTEGER PRIMARY KEY CHECK(id=1), profile TEXT NOT NULL);
  `)
  const duplicate = db.prepare(
    'SELECT 1 FROM history WHERE source=? AND (seq=? OR event_id=?) UNION ALL SELECT 1 FROM latest WHERE source=? AND event_id=? LIMIT 1',
  )
  const remember =
    db.prepare(`INSERT INTO latest VALUES(?,?,?,?,?) ON CONFLICT(source,stream) DO UPDATE
    SET seq=excluded.seq,event_id=excluded.event_id,body=excluded.body WHERE excluded.seq>latest.seq`)
  const record = db.prepare('INSERT INTO history VALUES(?,?,?,?)')
  const recordStep = db.prepare('INSERT INTO session_steps VALUES(?,?,?,?,?)')
  const readSteps =
    db.prepare(`SELECT body FROM session_steps WHERE source=? AND agent=? AND session=?
    ORDER BY seq DESC LIMIT ?`)
  const trimSteps = db.prepare(`DELETE FROM session_steps WHERE source=? AND seq <=
    (SELECT seq FROM session_steps WHERE source=? ORDER BY seq DESC LIMIT 1 OFFSET 10000)`)
  const recent = db.prepare(
    `SELECT seq,body FROM latest WHERE source=? UNION SELECT seq,body FROM history WHERE source=? ORDER BY seq`,
  )
  const trim = db.prepare(`DELETE FROM history WHERE source=? AND seq <=
    (SELECT seq FROM history WHERE source=? ORDER BY seq DESC LIMIT 1 OFFSET 500)`)
  const cleanup = db.prepare(`DELETE FROM latest WHERE source=? AND stream IN (
    SELECT stream FROM latest WHERE source=? AND stream LIKE 'task:%' ORDER BY seq DESC LIMIT -1 OFFSET 500)`)
  return {
    db,
    sessionSteps(source: string, agent: string, session: string) {
      return readSteps
        .all(source, agent, session, sessionStepLimit)
        .map((row) => storedSessionStep.parse(JSON.parse(String(row.body))))
    },
    read(source: string) {
      return recent
        .all(source, source)
        .map((row) => eventSchema.parse(JSON.parse(String(row.body))))
    },
    append(events: SpaceEvent[]) {
      if (!events.length) return []
      const accepted: SpaceEvent[] = []
      const source = events[0].sourceId
      db.exec('BEGIN IMMEDIATE')
      try {
        for (const e of events) {
          if (source !== e.sourceId) throw Error('Mixed sources')
          if (duplicate.get(source, e.sequence, e.eventId, source, e.eventId)) continue
          const body = JSON.stringify(e)
          if (!remember.run(source, stream(e), e.sequence, e.eventId, body).changes) continue
          if (e.type === 'agent.snapshot') {
            record.run(source, e.sequence, e.eventId, body)
            const step = e.data.sessionStep
            if (step)
              recordStep.run(
                source,
                e.agentId,
                step.sessionId,
                e.sequence,
                JSON.stringify({ ...step, sequence: e.sequence }),
              )
          }
          accepted.push(e)
        }
        trim.run(source, source)
        if (accepted.some((e) => e.type === 'agent.snapshot' && e.data.sessionStep))
          trimSteps.run(source, source)
        cleanup.run(source, source)
        db.exec('COMMIT')
        return accepted
      } catch (error) {
        db.exec('ROLLBACK')
        throw error
      }
    },
  }
}
