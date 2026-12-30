export const fileLimit = 20 * 1024 * 1024
export const fileCount = 8
export const fileTypes = new Map([
  ['png', 'image/png'],
  ['jpg', 'image/jpeg'],
  ['jpeg', 'image/jpeg'],
  ['webp', 'image/webp'],
  ['gif', 'image/gif'],
  ['pdf', 'application/pdf'],
  ['docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'],
  ['xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'],
  ['pptx', 'application/vnd.openxmlformats-officedocument.presentationml.presentation'],
  ['txt', 'text/plain'],
  ['md', 'text/markdown'],
  ['log', 'text/plain'],
  ['csv', 'text/csv'],
  ['json', 'application/json'],
])
export function mediaType(name: string) {
  if (!/^[\p{L}\p{N}][\p{L}\p{N} _().-]{0,149}\.[a-z0-9]+$/iu.test(name)) return
  return fileTypes.get(name.slice(name.lastIndexOf('.') + 1).toLowerCase())
}
export type Attachment = { id: string; name: string; size: number; type: string }
