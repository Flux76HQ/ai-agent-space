import type { DatabaseSync } from 'node:sqlite'
import { randomUUID } from 'node:crypto'
import { isUtf8 } from 'node:buffer'
import { z } from 'zod'
import { fileCount, fileLimit, mediaType } from '../src/files.ts'
import { decrypt, encrypt } from './auth.ts'

export const chatBodyLimit = 29 * 1024 * 1024

function validFile(name: string, bytes: Buffer) {
  const starts = (magic: string) => bytes.subarray(0, magic.length).toString('latin1') === magic
  switch (mediaType(name)) {
    case 'image/png':
      return starts('\x89PNG\r\n\x1a\n')
    case 'image/jpeg':
      return starts('\xff\xd8\xff')
    case 'image/gif':
      return starts('GIF87a') || starts('GIF89a')
    case 'image/webp':
      return starts('RIFF') && bytes.subarray(8, 12).toString() === 'WEBP'
    case 'application/pdf':
      return starts('%PDF-')
    case undefined:
      return false
  }
  const folder = { docx: 'word/', xlsx: 'xl/', pptx: 'ppt/' }[name.split('.').at(-1)!.toLowerCase()]
  if (folder)
    return (
      starts('PK\x03\x04') &&
      bytes.includes('[Content_Types].xml') &&
      bytes.includes(folder) &&
      !bytes.includes('vbaProject.bin')
    )
  return isUtf8(bytes) && !bytes.includes(0)
}

export const attachments = z
  .array(
    z.strictObject({
      name: z.string().max(160),
      data: z
        .string()
        .min(4)
        .max(Math.ceil(fileLimit / 3) * 4),
    }),
  )
  .min(1)
  .max(fileCount)
  .refine((files) => {
    let size = 0
    return files.every(({ name, data }) => {
      const bytes = Buffer.from(data, 'base64')
      size += bytes.length
      return size <= fileLimit && bytes.toString('base64') === data && validFile(name, bytes)
    })
  })

type Files = z.infer<typeof attachments>
export function chatFiles(db: DatabaseSync, key: Buffer) {
  db.exec(`CREATE TABLE IF NOT EXISTS chat_files (
    id TEXT PRIMARY KEY, message TEXT NOT NULL REFERENCES chat(id) ON DELETE CASCADE,
    direction TEXT NOT NULL, metadata TEXT NOT NULL, content TEXT NOT NULL
  ); CREATE INDEX IF NOT EXISTS files_by_message ON chat_files(message,direction);`)
  const insert = db.prepare('INSERT INTO chat_files VALUES (?,?,?,?,?)')
  const metadata = db.prepare(
    'SELECT id,metadata FROM chat_files WHERE message=? AND direction=? ORDER BY rowid',
  )
  const body = db.prepare('SELECT content FROM chat_files WHERE id=?')
  function list(message: string, direction: 'in' | 'out') {
    return metadata.all(message, direction).map((row) => {
      const { name, size }: { name: string; size: number } = JSON.parse(
        decrypt(String(row.metadata), key),
      )
      return { id: String(row.id), name, size, type: mediaType(name) }
    })
  }
  function content(id: string) {
    return decrypt(String(body.get(id)!.content), key)
  }
  return {
    list,
    content,
    incoming(message: string) {
      return list(message, 'in').map(({ id, name }) => ({ name, data: content(id) }))
    },
    save(
      message: string,
      direction: 'in' | 'out',
      files: Files | undefined,
      change: () => boolean,
    ) {
      db.exec('BEGIN IMMEDIATE')
      try {
        const saved = change()
        if (saved && files)
          for (const { name, data } of files) {
            const meta = JSON.stringify({ name, size: Buffer.byteLength(data, 'base64') })
            insert.run(randomUUID(), message, direction, encrypt(meta, key), encrypt(data, key))
          }
        db.exec('COMMIT')
        return saved
      } catch (error) {
        db.exec('ROLLBACK')
        throw error
      }
    },
  }
}
