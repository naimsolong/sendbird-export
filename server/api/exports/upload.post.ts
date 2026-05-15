import { writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { createWriteStream } from 'node:fs'
import { pipeline } from 'node:stream/promises'
import unzipper from 'unzipper'

const EXPECTED_FILES = [
  { path: 'channel_members/group_channels.csv', requiredHeaders: ['channel_url', 'member_id'] },
  { path: 'channels/group_channels.csv', requiredHeaders: ['channel_url', 'channel_name'] },
  { path: 'messages/group_channels.csv', requiredHeaders: ['message_id', 'channel_url', 'sender_id'] }
]

async function checkZipContents(buffer: Buffer): Promise<{ valid: boolean, error?: string, filename?: string }> {
  const directory = await unzipper.Open.buffer(buffer)
  
  for (const expected of EXPECTED_FILES) {
    const entry = directory.files.find(f => f.path === expected.path)
    
    if (!entry) {
      return { valid: false, error: `Missing required file: ${expected.path}` }
    }
    
    if (entry.type === 'Directory') {
      return { valid: false, error: `${expected.path} is a directory, expected file` }
    }
    
    const content = await entry.buffer()
    const firstLine = content.toString('utf-8').split('\n')[0].trim()
    const headers = firstLine.split(',').map(h => h.trim())
    
    for (const required of expected.requiredHeaders) {
      if (!headers.includes(required)) {
        return { valid: false, error: `${expected.path} missing required header: ${required}` }
      }
    }
  }
  
  return { valid: true }
}

export default defineEventHandler(async (event) => {
  const body = await readMultipartFormData(event)
  
  if (!body || body.length === 0) {
    throw createError({
      statusCode: 400,
      statusMessage: 'No file uploaded'
    })
  }
  
  const file = body.find(f => f.name === 'file')
  const typeField = body.find(f => f.name === 'type')
  
  if (!file) {
    throw createError({
      statusCode: 400,
      statusMessage: 'No file field found'
    })
  }
  
  if (!file.filename || !file.filename.endsWith('.zip')) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Only .zip files are allowed'
    })
  }
  
  const validation = await checkZipContents(file.data)
  
  if (!validation.valid) {
    throw createError({
      statusCode: 400,
      statusMessage: validation.error || 'Invalid zip format'
    })
  }
  
  const exportedDir = join(process.cwd(), 'exported')
  let filename = file.filename
  
  if (typeField && typeField.data) {
    const type = typeField.data.toString('utf-8')
    if (type === 'customer' || type === 'carer') {
      filename = filename.replace('.zip', `_${type}.zip`)
    }
  }
  
  const filePath = join(exportedDir, filename)
  
  await writeFile(filePath, file.data)
  
  console.log(`File uploaded: ${filename}`)
  
  return {
    success: true,
    filename: filename,
    message: 'File uploaded successfully'
  }
})