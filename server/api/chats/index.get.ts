import { readdir } from 'node:fs/promises'
import { join } from 'node:path'

export default defineEventHandler(async () => {
  const extractDir = join(process.cwd(), 'exported', 'extracted')
  
  const files = await readdir(extractDir)
  const messageFiles = files.filter(f => f.startsWith('messages_') && f.endsWith('.csv'))
  
  return messageFiles.map(f => f.replace('messages_', '').replace('.csv', ''))
})